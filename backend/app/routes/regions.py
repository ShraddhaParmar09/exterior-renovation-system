
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.project import Project, Region
from app.schemas.region import RegionsSaveRequest
from app.services.region_service import save_project_regions


router = APIRouter(prefix="/api/projects", tags=["Regions"])


@router.get("/{project_id}/regions")
def get_regions(
    project_id: str,
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found.",
        )

    saved_regions = db.query(Region).filter(
        Region.project_id == project_id
    ).all()

    return {
        "project_id": project_id,
        "total_regions": len(saved_regions),
        "regions": [
            {
                "region_id": region.region_id,
                "region_type": region.region_type,
                "polygon_coordinates": region.polygon_coordinates,
                "estimated_dimensions": region.estimated_dimensions,
                "is_confirmed": region.is_confirmed,
            }
            for region in saved_regions
        ],
    }


@router.post("/{project_id}/regions")
def save_regions(
    project_id: str,
    request: RegionsSaveRequest,
    db: Session = Depends(get_db),
):
    if not request.is_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Please confirm the regions before saving.",
        )

    saved_regions = save_project_regions(
        db=db,
        project_id=project_id,
        request=request,
    )

    if saved_regions is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found.",
        )

    return {
        "message": "Regions saved successfully.",
        "project_id": project_id,
        "total_regions": len(saved_regions),
        "regions": [
            {
                "region_id": region.region_id,
                "region_type": region.region_type,
                "polygon_coordinates": region.polygon_coordinates,
                "estimated_dimensions": region.estimated_dimensions,
                "is_confirmed": region.is_confirmed,
            }
            for region in saved_regions
        ],
    }
