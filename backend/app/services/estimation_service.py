import math

from sqlalchemy.orm import Session

from app.models.design import DesignVersion, MaterialAssignment
from app.models.project import Project, Region


WALL_REGION_TYPES = {
    "Main Wall",
    "Parapet Wall",
    "Roof Edge",
}

OPENING_REGION_TYPES = {
    "Window",
    "Door",
}


def calculate_paintable_areas(regions):
    """
    Calculate gross wall area, opening deductions and net paintable
    area. Distribute opening deductions proportionally across
    confirmed wall regions.
    """

    wall_regions = []
    gross_wall_area = 0.0
    opening_area = 0.0

    for region in regions:
        if not region.is_confirmed:
            continue

        dimensions = region.estimated_dimensions or {}

        if not dimensions.get("is_confirmed"):
            continue

        area = float(dimensions.get("area_sq_ft") or 0)

        if area <= 0:
            continue

        if region.region_type in WALL_REGION_TYPES:
            wall_regions.append({
                "region_id": region.region_id,
                "area": area,
            })
            gross_wall_area += area

        elif region.region_type in OPENING_REGION_TYPES:
            opening_area += area

    net_paintable_area = max(
        0.0,
        gross_wall_area - opening_area,
    )

    paintable_areas = {}

    for region in wall_regions:
        proportion = (
            region["area"] / gross_wall_area
            if gross_wall_area > 0
            else 0
        )

        adjusted_area = net_paintable_area * proportion

        paintable_areas[region["region_id"]] = round(
            adjusted_area,
            2,
        )

    return {
        "gross_wall_area_sq_ft": round(gross_wall_area, 2),
        "opening_area_sq_ft": round(opening_area, 2),
        "net_paintable_area_sq_ft": round(
            net_paintable_area,
            2,
        ),
        "paintable_areas": paintable_areas,
    }


def calculate_quantity(
    category,
    unit,
    area,
    railing_length,
    coverage,
    wastage_percentage,
    coats=1,
    tile_width=None,
    tile_height=None,
    railing_allowance=0,
):
    """Calculate material quantity, wastage and final required quantity."""

    category = (category or "").strip().lower()
    wastage_percentage = float(wastage_percentage)

    if not 0 <= wastage_percentage <= 100:
        raise ValueError("Wastage must be between 0 and 100 percent.")

    if unit == "running ft":
        if railing_length is None:
            return None

        base_quantity = float(railing_length)
        allowance_quantity = float(railing_allowance or 0)

        if base_quantity <= 0 or allowance_quantity < 0:
            raise ValueError("Invalid railing length or allowance.")

        adjusted_quantity = base_quantity + allowance_quantity

        wastage_quantity = (
            adjusted_quantity * wastage_percentage / 100
        )

        final_quantity = adjusted_quantity + wastage_quantity

        return {
            "base_quantity": round(base_quantity, 2),
            "allowance_quantity": round(allowance_quantity, 2),
            "wastage_quantity": round(wastage_quantity, 2),
            "final_quantity": round(final_quantity, 2),
            "billable_quantity": round(final_quantity, 2),
            "unit": unit,
            "billable_unit": unit,
            "calculation_method": (
                "Measured railing length + allowance + wastage"
            ),
        }

    if area is None:
        return None

    area = float(area)
    coverage = float(coverage or 0)

    if area <= 0:
        return None

    if "paint" in category:
        if coverage <= 0:
            raise ValueError(
                "Paint coverage must be greater than zero."
            )

        if int(coats) < 1:
            raise ValueError(
                "Number of coats must be at least one."
            )

        base_quantity = (area * int(coats)) / coverage

        method = "Area × coats ÷ coverage"

        wastage_quantity = (
            base_quantity * wastage_percentage / 100
        )

        final_quantity = base_quantity + wastage_quantity

        billable_quantity = final_quantity
        billable_unit = unit

    elif "tile" in category:
        if (
            tile_width is None
            or tile_height is None
            or float(tile_width) <= 0
            or float(tile_height) <= 0
        ):
            raise ValueError(
                "Valid tile width and height are required."
            )

        tile_area = float(tile_width) * float(tile_height)

        base_quantity = area / tile_area

        wastage_quantity = (
            base_quantity * wastage_percentage / 100
        )

        final_quantity = math.ceil(
            base_quantity + wastage_quantity
        )

        billable_quantity = final_quantity * tile_area
        billable_unit = "sq ft"

        wastage_quantity = final_quantity - base_quantity

        method = "Surface area ÷ tile area"

    elif "stone cladding" in category:
        # Stone cladding is sold per square foot.
        # Do not divide the surface area by catalogue coverage.
        base_quantity = area

        wastage_quantity = (
            base_quantity * wastage_percentage / 100
        )

        final_quantity = base_quantity + wastage_quantity

        billable_quantity = final_quantity
        billable_unit = unit

        method = "Surface area + wastage"

    else:
        if coverage <= 0:
            raise ValueError(
                "Material coverage must be greater than zero."
            )

        base_quantity = area / coverage

        wastage_quantity = (
            base_quantity * wastage_percentage / 100
        )

        final_quantity = base_quantity + wastage_quantity

        billable_quantity = final_quantity
        billable_unit = unit

        method = "Surface area ÷ material coverage"

    return {
        "base_quantity": round(base_quantity, 2),
        "allowance_quantity": 0,
        "wastage_quantity": round(wastage_quantity, 2),
        "final_quantity": round(final_quantity, 2),
        "unit": "pieces" if "tile" in category else unit,
        "billable_quantity": round(billable_quantity, 2),
        "billable_unit": billable_unit,
        "calculation_method": method,
    }


def get_default_labour_method(category, unit):
    """
    Use quantity-based labour for railing and area-based labour
    for surface materials by default.
    """

    category = (category or "").strip().lower()

    if unit == "running ft" or "railing" in category:
        return "quantity"

    return "area"


def calculate_project_estimation(
    db: Session,
    project_id: str,
    design_version_id: str,
    settings: list,
):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        raise ValueError("Project not found.")

    version = db.query(DesignVersion).filter(
        DesignVersion.design_version_id == design_version_id,
        DesignVersion.project_id == project_id,
    ).first()

    if version is None:
        raise ValueError(
            "Design version does not belong to this project."
        )

    assignments = db.query(MaterialAssignment).filter(
        MaterialAssignment.project_id == project_id,
        MaterialAssignment.design_version_id == design_version_id,
    ).all()

    regions = db.query(Region).filter(
        Region.project_id == project_id
    ).all()

    regions_by_id = {
        region.region_id: region
        for region in regions
    }

    settings_by_region = {
        item.region_id: item
        for item in settings
    }

    area_summary = calculate_paintable_areas(regions)

    paintable_areas = area_summary["paintable_areas"]

    results = []

    total_material_cost = 0.0
    total_labour_cost = 0.0

    category_totals = {}

    for assignment in assignments:
        region = regions_by_id.get(assignment.region_id)

        if region is None:
            continue

        dimensions = region.estimated_dimensions or {}

        override = settings_by_region.get(
            assignment.region_id
        )

        category = assignment.category_snapshot or ""

        is_paint = "paint" in category.lower()
        is_railing = assignment.unit_snapshot == "running ft"

        original_area = dimensions.get("area_sq_ft")

        calculation_area = original_area

        if is_paint and region.region_type in WALL_REGION_TYPES:
            calculation_area = paintable_areas.get(
                region.region_id,
                0,
            )

        result = {
            "assignment_id": assignment.assignment_id,
            "region_id": assignment.region_id,
            "region_type": region.region_type,
            "building_section": region.region_type,
            "material_id": assignment.material_id,
            "material_name": assignment.material_name_snapshot,
            "selected_material": assignment.material_name_snapshot,
            "category": category,
            "unit": assignment.unit_snapshot,
            "status": "calculated",
        }

        if (
            not region.is_confirmed
            or not dimensions.get("is_confirmed")
        ):
            result.update({
                "status": "measurement_not_confirmed",
                "message": (
                    "Confirm this region's measurements in Step 8."
                ),
            })

            results.append(result)
            continue

        area = calculation_area
        railing_length = dimensions.get(
            "railing_length_ft"
        )

        if is_railing and railing_length is None:
            result.update({
                "status": "missing_measurement",
                "message": "Railing length is not available.",
            })

            results.append(result)
            continue

        if not is_railing and area is None:
            result.update({
                "status": "missing_measurement",
                "message": "Surface area is not available.",
            })

            results.append(result)
            continue

        if is_paint and region.region_type in WALL_REGION_TYPES:
            if area <= 0:
                result.update({
                    "status": "missing_measurement",
                    "message": (
                        "No paintable wall area remains after "
                        "subtracting window and door openings."
                    ),
                    "original_surface_area_sq_ft": original_area,
                    "paintable_surface_area_sq_ft": 0,
                })

                results.append(result)
                continue

        coverage = (
            override.coverage_per_unit
            if override and override.coverage_per_unit is not None
            else assignment.coverage_per_unit_snapshot
        )

        wastage = (
            override.wastage_percentage
            if override and override.wastage_percentage is not None
            else assignment.wastage_percentage_snapshot
        )

        coats = (
            override.coats
            if override and override.coats is not None
            else 1
        )

        tile_width = (
            override.tile_width_ft
            if override
            else None
        )

        tile_height = (
            override.tile_height_ft
            if override
            else None
        )

        railing_allowance = (
            override.railing_allowance_ft
            if override and override.railing_allowance_ft is not None
            else 0
        )

        material_rate = (
            override.material_rate
            if override and override.material_rate is not None
            else assignment.material_rate_snapshot
        )

        labour_rate = (
            override.labour_rate
            if override and override.labour_rate is not None
            else assignment.labour_rate_snapshot
        )

        material_rate = float(material_rate or 0)
        labour_rate = float(labour_rate or 0)

        labour_method = (
            override.labour_method
            if override and override.labour_method is not None
            else get_default_labour_method(
                category,
                assignment.unit_snapshot,
            )
        )

        try:
            quantity = calculate_quantity(
                category=category,
                unit=assignment.unit_snapshot,
                area=area,
                railing_length=railing_length,
                coverage=coverage,
                wastage_percentage=wastage,
                coats=coats,
                tile_width=tile_width,
                tile_height=tile_height,
                railing_allowance=railing_allowance,
            )

        except ValueError as error:
            result.update({
                "status": "invalid_settings",
                "message": str(error),
            })

            results.append(result)
            continue

        if quantity is None:
            result.update({
                "status": "missing_measurement",
                "message": "A valid measurement is required.",
            })

            results.append(result)
            continue

        material_cost = (
            quantity["billable_quantity"] * material_rate
        )

        if labour_method == "area":
            if area is None or area <= 0:
                result.update({
                    "status": "invalid_settings",
                    "message": (
                        "Area-based labour requires a valid "
                        "surface area measurement."
                    ),
                })

                results.append(result)
                continue

            labour_basis_quantity = float(area)
            labour_basis_unit = "sq ft"
            labour_rate_unit = "INR / sq ft"

        elif labour_method == "quantity":
            labour_basis_quantity = quantity["billable_quantity"]
            labour_basis_unit = quantity["billable_unit"]
            labour_rate_unit = (
                f"INR / {quantity['billable_unit']}"
            )

        else:
            result.update({
                "status": "invalid_settings",
                "message": "Unsupported labour calculation method.",
            })

            results.append(result)
            continue

        labour_cost = (
            labour_basis_quantity * labour_rate
        )

        total_cost = material_cost + labour_cost

        result.update({
            **quantity,
            "surface_area_sq_ft": area,
            "estimated_area_sq_ft": (
                None if is_railing else area
            ),
            "original_surface_area_sq_ft": original_area,
            "measured_railing_length_ft": railing_length,
            "estimated_length_ft": (
                railing_length if is_railing else None
            ),
            "coverage_per_unit": coverage,
            "wastage_percentage": wastage,
            "coats": coats,
            "material_rate": round(material_rate, 2),
            "material_rate_unit": (
                f"INR / {quantity['billable_unit']}"
            ),
            "material_cost": round(material_cost, 2),
            "labour_method": labour_method,
            "labour_rate": round(labour_rate, 2),
            "labour_rate_unit": labour_rate_unit,
            "labour_cost_basis_quantity": round(
                labour_basis_quantity,
                2,
            ),
            "labour_cost_basis_unit": labour_basis_unit,
            "labour_cost": round(labour_cost, 2),
            "total_cost": round(total_cost, 2),
        })

        total_material_cost += material_cost
        total_labour_cost += labour_cost

        if category not in category_totals:
            category_totals[category] = {
                "category": category,
                "assignment_count": 0,
                "material_cost": 0.0,
                "labour_cost": 0.0,
                "total_cost": 0.0,
            }

        category_totals[category]["assignment_count"] += 1
        category_totals[category]["material_cost"] += material_cost
        category_totals[category]["labour_cost"] += labour_cost
        category_totals[category]["total_cost"] += total_cost

        results.append(result)

    formatted_category_totals = []

    for totals in category_totals.values():
        formatted_category_totals.append({
            "category": totals["category"],
            "assignment_count": totals["assignment_count"],
            "material_cost": round(
                totals["material_cost"],
                2,
            ),
            "labour_cost": round(
                totals["labour_cost"],
                2,
            ),
            "total_cost": round(
                totals["total_cost"],
                2,
            ),
        })

    return {
        "project_id": project_id,
        "design_version_id": design_version_id,
        "design_version_name": version.name,
        "total_assignments": len(assignments),
        "calculated_assignments": sum(
            item["status"] == "calculated"
            for item in results
        ),
        "area_summary": area_summary,
        "results": results,
        "category_totals": formatted_category_totals,
        "total_material_cost": round(
            total_material_cost,
            2,
        ),
        "total_labour_cost": round(
            total_labour_cost,
            2,
        ),
        "grand_total": round(
            total_material_cost + total_labour_cost,
            2,
        ),
        "currency": "INR",
        "notice": (
            "Quantities and costs are planning estimates based on "
            "saved measurements and illustrative catalogue rates. "
            "Labour costs use the selected area-based or "
            "quantity-based calculation method."
        ),
    }