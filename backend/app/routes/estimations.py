
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.estimate import Estimate
from app.models.project import Project
from app.schemas.estimation import EstimationRequest
from app.services.estimation_service import calculate_project_estimation


router = APIRouter(
    prefix="/api/projects",
    tags=["Estimation"],
)


def serialize_estimate(estimate):
    return {
        "estimate_id": estimate.estimate_id,
        "project_id": estimate.project_id,
        "design_version_id": estimate.design_version_id,
        "total_area": estimate.total_area,
        "required_quantities": estimate.required_quantities,
        "material_costs": estimate.material_costs,
        "labour_costs": estimate.labour_costs,
        "total_material_cost": estimate.total_material_cost,
        "total_labour_cost": estimate.total_labour_cost,
        "grand_total": estimate.grand_total,
        "settings": estimate.settings,
        "result": estimate.result_data,
        "created_at": estimate.created_at,
        "updated_at": estimate.updated_at,
    }


@router.post(
    "/{project_id}/design-versions/{design_version_id}/estimation"
)
def calculate_estimation(
    project_id: str,
    design_version_id: str,
    request: EstimationRequest,
    db: Session = Depends(get_db),
):
    try:
        result = calculate_project_estimation(
            db=db,
            project_id=project_id,
            design_version_id=design_version_id,
            settings=request.settings,
        )

        settings_data = [
            item.model_dump()
            for item in request.settings
        ]

        estimate = db.query(Estimate).filter(
            Estimate.project_id == project_id,
            Estimate.design_version_id == design_version_id,
        ).first()

        if estimate is None:
            estimate = Estimate(
                estimate_id=str(uuid4()),
                project_id=project_id,
                design_version_id=design_version_id,
                required_quantities=[],
                material_costs=[],
                labour_costs=[],
                settings=[],
                result_data={},
            )
            db.add(estimate)

        calculated_results = [
            item
            for item in result["results"]
            if item["status"] == "calculated"
        ]

        estimate.total_area = float(
            result["area_summary"].get(
                "net_paintable_area_sq_ft",
                0,
            ) or 0
        )

        estimate.required_quantities = [
            {
                "assignment_id": item["assignment_id"],
                "region_id": item["region_id"],
                "material_name": item["material_name"],
                "quantity": item["final_quantity"],
                "unit": item["unit"],
                "billable_quantity": item["billable_quantity"],
                "billable_unit": item["billable_unit"],
            }
            for item in calculated_results
        ]

        estimate.material_costs = [
            {
                "assignment_id": item["assignment_id"],
                "region_id": item["region_id"],
                "material_name": item["material_name"],
                "material_rate": item["material_rate"],
                "material_cost": item["material_cost"],
            }
            for item in calculated_results
        ]

        estimate.labour_costs = [
            {
                "assignment_id": item["assignment_id"],
                "region_id": item["region_id"],
                "labour_method": item["labour_method"],
                "labour_rate": item["labour_rate"],
                "labour_cost": item["labour_cost"],
            }
            for item in calculated_results
        ]

        estimate.settings = settings_data
        estimate.result_data = result

        estimate.total_material_cost = result["total_material_cost"]
        estimate.total_labour_cost = result["total_labour_cost"]
        estimate.grand_total = result["grand_total"]

        project = db.query(Project).filter(
            Project.project_id == project_id
        ).first()

        project.status = "Estimated"

        db.commit()
        db.refresh(estimate)

        response = dict(result)
        response["estimate_id"] = estimate.estimate_id
        response["saved_at"] = estimate.updated_at

        return response

    except ValueError as error:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except Exception:
        db.rollback()
        raise


@router.get(
    "/{project_id}/design-versions/{design_version_id}/estimation"
)
def get_saved_estimation(
    project_id: str,
    design_version_id: str,
    db: Session = Depends(get_db),
):
    estimate = db.query(Estimate).filter(
        Estimate.project_id == project_id,
        Estimate.design_version_id == design_version_id,
    ).first()

    if estimate is None:
        raise HTTPException(
            status_code=404,
            detail="No saved estimate exists for this design version.",
        )

    return serialize_estimate(estimate)
