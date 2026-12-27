
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.design import (
    DesignVersionCreate,
    DesignVersionResponse,
    DesignVersionsResponse,
    MaterialAssignmentCreate,
    MaterialAssignmentResponse,
    MaterialAssignmentsResponse,
)
from app.services.design_service import (
    assign_material_to_region,
    create_design_version,
    get_design_versions,
    get_material_assignments,
    get_suitable_material_categories,
)


router = APIRouter(
    prefix="/api/projects",
    tags=["Design Versions and Material Assignments"],
)


@router.post(
    "/{project_id}/design-versions",
    response_model=DesignVersionResponse,
)
def create_version(
    project_id: str,
    request: DesignVersionCreate,
    db: Session = Depends(get_db),
):
    try:
        return create_design_version(
            db=db,
            project_id=project_id,
            name=request.name,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )


@router.get(
    "/{project_id}/design-versions",
    response_model=DesignVersionsResponse,
)
def list_versions(
    project_id: str,
    db: Session = Depends(get_db),
):
    try:
        versions = get_design_versions(
            db=db,
            project_id=project_id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )

    return {
        "project_id": project_id,
        "total_versions": len(versions),
        "versions": versions,
    }


@router.get(
    "/{project_id}/design-versions/{design_version_id}/assignments",
    response_model=MaterialAssignmentsResponse,
)
def list_assignments(
    project_id: str,
    design_version_id: str,
    db: Session = Depends(get_db),
):
    try:
        assignments = get_material_assignments(
            db=db,
            project_id=project_id,
            design_version_id=design_version_id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )

    return {
        "project_id": project_id,
        "design_version_id": design_version_id,
        "total_assignments": len(assignments),
        "assignments": assignments,
    }


@router.put(
    "/{project_id}/design-versions/{design_version_id}/regions/{region_id}/material",
    response_model=MaterialAssignmentResponse,
)
def save_region_material(
    project_id: str,
    design_version_id: str,
    region_id: str,
    request: MaterialAssignmentCreate,
    db: Session = Depends(get_db),
):
    try:
        return assign_material_to_region(
            db=db,
            project_id=project_id,
            region_id=region_id,
            design_version_id=design_version_id,
            material_id=request.material_id,
        )
    except ValueError as error:
        message = str(error)

        if message in {
            "Project not found.",
            "Region not found in this project.",
            "Design version not found in this project.",
            "Material not found.",
        }:
            status_code = 404
        else:
            status_code = 400

        raise HTTPException(
            status_code=status_code,
            detail=message,
        )


@router.get(
    "/{project_id}/regions/{region_id}/suitable-material-categories",
)
def list_suitable_categories(
    project_id: str,
    region_id: str,
    db: Session = Depends(get_db),
):
    from app.models.project import Region

    region = db.query(Region).filter(
        Region.project_id == project_id,
        Region.region_id == region_id,
    ).first()

    if region is None:
        raise HTTPException(
            status_code=404,
            detail="Region not found in this project.",
        )

    if not region.is_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Please confirm the region first.",
        )

    categories = get_suitable_material_categories(
        region.region_type
    )

    return {
        "project_id": project_id,
        "region_id": region_id,
        "region_type": region.region_type,
        "suitable_categories": categories,
    }
