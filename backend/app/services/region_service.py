
import math
import re
import shutil
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw
from sqlalchemy.orm import Session

from app.models.project import Project, Region
from app.models.design import MaterialAssignment
from app.schemas.region import RegionsSaveRequest


BACKEND_DIR = Path(__file__).resolve().parents[2]
UPLOAD_DIR = BACKEND_DIR / "uploads"
MASK_DIR = BACKEND_DIR / "masks"


def generate_region_mask(
    image_width: int,
    image_height: int,
    polygon_coordinates: list[float],
    output_path: Path,
):
    """
    Generate a black-and-white PNG mask for one building region.

    White (255): selected polygon area.
    Black (0): all remaining image areas.
    """

    if len(polygon_coordinates) < 6:
        raise ValueError(
            "A region must contain at least three polygon points."
        )

    if len(polygon_coordinates) % 2 != 0:
        raise ValueError(
            "Polygon coordinates must contain x and y pairs."
        )

    points = []

    for index in range(0, len(polygon_coordinates), 2):
        x = float(polygon_coordinates[index])
        y = float(polygon_coordinates[index + 1])

        if not math.isfinite(x) or not math.isfinite(y):
            raise ValueError(
                "Polygon coordinates must be valid finite numbers."
            )

        if not (0 <= x <= image_width and 0 <= y <= image_height):
            raise ValueError(
                "Polygon coordinates must be within the original image."
            )

        points.append((x, y))

    mask = Image.new(
        "L",
        (image_width, image_height),
        0,
    )

    draw = ImageDraw.Draw(mask)

    draw.polygon(
        points,
        fill=255,
    )

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    mask.save(
        output_path,
        format="PNG",
    )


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

    image_path = UPLOAD_DIR / project.image_filename

    if not image_path.is_file():
        raise ValueError(
            "The original uploaded house image could not be found."
        )

    with Image.open(image_path) as image:
        image_width, image_height = image.size

    if (
        image_width != project.image_width
        or image_height != project.image_height
    ):
        raise ValueError(
            "The original image dimensions do not match the saved project."
        )

    project_mask_dir = MASK_DIR / project_id
    project_mask_dir.mkdir(
        parents=True,
        exist_ok=True,
    )

    existing_regions = db.query(Region).filter(
        Region.project_id == project_id
    ).all()

    existing_regions_by_id = {
        region.region_id: region
        for region in existing_regions
    }

    submitted_region_ids = set()

    staging_dir = Path(
        tempfile.mkdtemp(
            prefix=".staging-",
            dir=project_mask_dir,
        )
    )

    try:
        for region_data in request.regions:
            region_id = region_data.region_id

            if not re.fullmatch(r"[A-Za-z0-9_-]+", region_id):
                raise ValueError(
                    "Region IDs may contain only letters, numbers, "
                    "underscores, and hyphens."
                )

            if region_id in submitted_region_ids:
                raise ValueError(
                    f"Duplicate region ID: {region_id}"
                )

            submitted_region_ids.add(region_id)

            mask_filename = f"{region_id}.png"
            staged_mask_path = staging_dir / mask_filename

            generate_region_mask(
                image_width=image_width,
                image_height=image_height,
                polygon_coordinates=region_data.polygon_coordinates,
                output_path=staged_mask_path,
            )

            mask_url = (
                f"/masks/{project_id}/{mask_filename}"
            )

            existing_region = existing_regions_by_id.get(
                region_id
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
                existing_region.mask_path = mask_url

            else:
                db.add(
                    Region(
                        region_id=region_id,
                        project_id=project_id,
                        region_type=region_data.region_type,
                        polygon_coordinates=(
                            region_data.polygon_coordinates
                        ),
                        estimated_dimensions=(
                            region_data.estimated_dimensions
                        ),
                        is_confirmed=request.is_confirmed,
                        mask_path=mask_url,
                    )
                )

        # Remove material assignments and database records for
        # regions that are no longer included in the submitted design.
        deleted_region_ids = [
            region.region_id
            for region in existing_regions
            if region.region_id not in submitted_region_ids
        ]

        for region_id in deleted_region_ids:
            db.query(MaterialAssignment).filter(
                MaterialAssignment.project_id == project_id,
                MaterialAssignment.region_id == region_id,
            ).delete(synchronize_session=False)

        for region in existing_regions:
            if region.region_id not in submitted_region_ids:
                db.delete(region)

        db.commit()

        # Move generated masks into their permanent locations.
        for staged_mask in staging_dir.iterdir():
            final_mask_path = project_mask_dir / staged_mask.name
            staged_mask.replace(final_mask_path)

        # Remove masks belonging to deleted regions.
        for region_id in deleted_region_ids:
            old_mask_path = project_mask_dir / f"{region_id}.png"

            if old_mask_path.is_file():
                old_mask_path.unlink()

        return db.query(Region).filter(
            Region.project_id == project_id
        ).all()

    except Exception:
        db.rollback()
        raise

    finally:
        shutil.rmtree(
            staging_dir,
            ignore_errors=True,
        )
