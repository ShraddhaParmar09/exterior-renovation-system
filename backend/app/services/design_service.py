
from uuid import uuid4

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.design import DesignVersion, MaterialAssignment
from app.models.material import Material
from app.models.project import Project, Region


SUITABLE_MATERIAL_CATEGORIES = {
    "Main Wall": [
        "Paint",
        "Stone Cladding",
        "Tiles",
        "Texture Finish",
        "Panels",
    ],
    "Balcony": [
        "Paint",
        "Stone Cladding",
        "Tiles",
        "Texture Finish",
        "Glass Railing",
        "Metal Railing",
        "Panels",
    ],
    "Pillar": [
        "Paint",
        "Stone Cladding",
        "Tiles",
        "Texture Finish",
        "Panels",
    ],
    "Parapet Wall": [
        "Paint",
        "Stone Cladding",
        "Tiles",
        "Texture Finish",
        "Panels",
    ],
    "Gate Area": [
        "Paint",
        "Stone Cladding",
        "Tiles",
        "Texture Finish",
        "Glass Railing",
        "Metal Railing",
        "Panels",
    ],
    "Roof Edge": [
        "Paint",
        "Stone Cladding",
        "Tiles",
        "Texture Finish",
        "Panels",
    ],
}


def get_suitable_material_categories(region_type: str):
    return SUITABLE_MATERIAL_CATEGORIES.get(region_type, [])


def create_design_version(
    db: Session,
    project_id: str,
    name: str,
):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        raise ValueError("Project not found.")

    latest_version = db.query(
        func.max(DesignVersion.version_number)
    ).filter(
        DesignVersion.project_id == project_id
    ).scalar()

    next_version_number = (latest_version or 0) + 1

    design_version = DesignVersion(
        design_version_id=str(uuid4()),
        project_id=project_id,
        version_number=next_version_number,
        name=name.strip(),
    )

    db.add(design_version)
    db.commit()
    db.refresh(design_version)

    return design_version


def get_design_versions(
    db: Session,
    project_id: str,
):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        raise ValueError("Project not found.")

    return db.query(DesignVersion).filter(
        DesignVersion.project_id == project_id
    ).order_by(
        DesignVersion.version_number
    ).all()


def get_material_assignments(
    db: Session,
    project_id: str,
    design_version_id: str,
):
    design_version = db.query(DesignVersion).filter(
        DesignVersion.design_version_id == design_version_id,
        DesignVersion.project_id == project_id,
    ).first()

    if design_version is None:
        raise ValueError("Design version not found.")

    return db.query(MaterialAssignment).filter(
        MaterialAssignment.project_id == project_id,
        MaterialAssignment.design_version_id == design_version_id,
    ).all()


def assign_material_to_region(
    db: Session,
    project_id: str,
    region_id: str,
    design_version_id: str,
    material_id: str,
):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        raise ValueError("Project not found.")

    region = db.query(Region).filter(
        Region.project_id == project_id,
        Region.region_id == region_id,
    ).first()

    if region is None:
        raise ValueError("Region not found in this project.")

    if not region.is_confirmed:
        raise ValueError(
            "Please confirm the region before assigning a material."
        )

    design_version = db.query(DesignVersion).filter(
        DesignVersion.design_version_id == design_version_id,
        DesignVersion.project_id == project_id,
    ).first()

    if design_version is None:
        raise ValueError(
            "Design version not found in this project."
        )

    material = db.query(Material).filter(
        Material.material_id == material_id
    ).first()

    if material is None:
        raise ValueError("Material not found.")

    suitable_categories = get_suitable_material_categories(
        region.region_type
    )

    if not suitable_categories:
        raise ValueError(
            f"Material assignment is not supported for "
            f"the region type '{region.region_type}'."
        )

    if material.category not in suitable_categories:
        raise ValueError(
            f"{material.category} is not suitable for "
            f"{region.region_type}."
        )

    assignment = db.query(MaterialAssignment).filter(
        MaterialAssignment.project_id == project_id,
        MaterialAssignment.region_id == region_id,
        MaterialAssignment.design_version_id == design_version_id,
    ).first()

    if assignment is None:
        assignment = MaterialAssignment(
            assignment_id=str(uuid4()),
            project_id=project_id,
            region_id=region_id,
            design_version_id=design_version_id,
            material_id=material.material_id,
        )
        db.add(assignment)

    # Save a snapshot so future catalogue changes do not
    # silently change this design's material details.
    assignment.material_id = material.material_id
    assignment.material_name_snapshot = material.name
    assignment.category_snapshot = material.category
    assignment.unit_snapshot = material.unit
    assignment.material_rate_snapshot = material.material_rate
    assignment.labour_rate_snapshot = material.labour_rate
    assignment.coverage_per_unit_snapshot = material.coverage_per_unit
    assignment.wastage_percentage_snapshot = material.wastage_percentage
    assignment.texture_preview_snapshot = material.texture_preview

    try:
        db.commit()
        db.refresh(assignment)
    except Exception:
        db.rollback()
        raise

    return assignment
