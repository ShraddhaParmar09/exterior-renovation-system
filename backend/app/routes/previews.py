
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.preview_service import generate_design_preview


router = APIRouter(
    prefix="/api/projects",
    tags=["Renovation Preview"],
)


@router.post(
    "/{project_id}/design-versions/{design_version_id}/preview",
)
def create_renovation_preview(
    project_id: str,
    design_version_id: str,
    db: Session = Depends(get_db),
):
    try:
        return generate_design_preview(
            db=db,
            project_id=project_id,
            design_version_id=design_version_id,
        )

    except ValueError as error:
        message = str(error)

        if message in {
            "Project not found.",
            "Design version not found in this project.",
        }:
            status_code = 404
        elif message == (
            "No materials have been assigned in this design version. "
            "Please assign at least one material before generating a preview."
        ):
            status_code = 400
        else:
            status_code = 400

        raise HTTPException(
            status_code=status_code,
            detail=message,
        )
