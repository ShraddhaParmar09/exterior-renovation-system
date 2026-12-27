
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.estimation import EstimationRequest
from app.services.estimation_service import calculate_project_estimation


router = APIRouter(
    prefix="/api/projects",
    tags=["Estimation"],
)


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
        return calculate_project_estimation(
            db=db,
            project_id=project_id,
            design_version_id=design_version_id,
            settings=request.settings,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )
