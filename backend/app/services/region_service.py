
from sqlalchemy.orm import Session

from app.models.project import Project, Region
from app.schemas.region import RegionsSaveRequest


def save_project_regions(
    db: Session,
    project_id: str,
    request: RegionsSaveRequest,
):
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        return None

    existing_regions = db.query(Region).filter(
        Region.project_id == project_id
    ).all()

    existing_regions_by_id = {
        region.region_id: region
        for region in existing_regions
    }

    submitted_region_ids = set()

    for region_data in request.regions:
        submitted_region_ids.add(region_data.region_id)

        existing_region = existing_regions_by_id.get(
            region_data.region_id
        )

        if existing_region:
            existing_region.region_type = region_data.region_type
            existing_region.polygon_coordinates = (
                region_data.polygon_coordinates
            )
            existing_region.estimated_dimensions = (
                region_data.estimated_dimensions
            )
            existing_region.is_confirmed = request.is_confirmed

        else:
            db.add(
                Region(
                    region_id=region_data.region_id,
                    project_id=project_id,
                    region_type=region_data.region_type,
                    polygon_coordinates=region_data.polygon_coordinates,
                    estimated_dimensions=region_data.estimated_dimensions,
                    is_confirmed=request.is_confirmed,
                )
            )

    for region in existing_regions:
        if region.region_id not in submitted_region_ids:
            db.delete(region)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    return db.query(Region).filter(
        Region.project_id == project_id
    ).all()
