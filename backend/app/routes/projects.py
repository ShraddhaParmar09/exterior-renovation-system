
import io
import uuid
from pathlib import Path

import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from PIL import Image, ImageStat, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.project import Project


router = APIRouter(prefix="/api/projects", tags=["Projects"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
MIN_IMAGE_DIMENSION = 300

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
}


def check_image_quality(image: Image.Image) -> list[str]:
    """Return warnings for potentially poor-quality images."""
    warnings = []

    grayscale = image.convert("L")
    brightness = ImageStat.Stat(grayscale).mean[0]

    if brightness < 40:
        warnings.append(
            "The image appears too dark. Try uploading a brighter photo."
        )
    elif brightness > 220:
        warnings.append(
            "The image appears overexposed. Try uploading a clearer photo."
        )

    # Blur detection using the variance of the Laplacian.
    import cv2

    image_array = np.array(grayscale)
    laplacian_variance = cv2.Laplacian(
        image_array, cv2.CV_64F
    ).var()

    if laplacian_variance < 50:
        warnings.append(
            "The image may be blurry. A sharper photo is recommended."
        )

    return warnings


@router.post("/upload")
async def upload_house_image(
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    if file is None:
        raise HTTPException(
            status_code=400,
            detail="Please select an image to upload.",
        )

    extension = Path(file.filename or "").suffix.lower()

    if extension not in {".jpg", ".jpeg", ".png"}:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Please upload a JPG, JPEG, or PNG image.",
        )

    if file.content_type not in {"image/jpeg", "image/png"}:
        raise HTTPException(
            status_code=400,
            detail="Invalid file content type. Please upload a JPG, JPEG, or PNG image.",
        )

    contents = await file.read(MAX_FILE_SIZE + 1)

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty.",
        )

    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail="Image size exceeds the maximum allowed limit of 10 MB.",
        )

    try:
        with Image.open(io.BytesIO(contents)) as image:
            image.verify()

        with Image.open(io.BytesIO(contents)) as image:
            if image.format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded file is not a valid JPEG or PNG image.",
                )

            if image.format == "JPEG" and extension not in {
                ".jpg",
                ".jpeg",
            }:
                raise HTTPException(
                    status_code=400,
                    detail="The file extension does not match the image format.",
                )

            if image.format == "PNG" and extension != ".png":
                raise HTTPException(
                    status_code=400,
                    detail="The file extension does not match the image format.",
                )

            width, height = image.size

            if (
                width < MIN_IMAGE_DIMENSION
                or height < MIN_IMAGE_DIMENSION
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Image resolution is too small. Please upload an image with dimensions of at least 300 × 300 pixels.",
                )

            warnings = check_image_quality(image)

            image_format = image.format
            image_mode = image.mode

    except HTTPException:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
    ):
        raise HTTPException(
            status_code=400,
            detail="Unable to read this image. Please upload a valid JPG or PNG file.",
        )

    project_id = str(uuid.uuid4())
    saved_filename = (
        f"{project_id}{ALLOWED_FORMATS[image_format]}"
    )
    save_path = UPLOAD_DIR / saved_filename

    save_path.write_bytes(contents)

    # Save project metadata in the database.
    db_project = Project(
        project_id=project_id,
        image_filename=saved_filename,
        image_url=f"/uploads/{saved_filename}",
        image_width=width,
        image_height=height,
    )

    db.add(db_project)
    db.commit()

    return {
        "message": "House image uploaded successfully.",
        "project_id": project_id,
        "image": {
            "filename": saved_filename,
            "image_url": f"/uploads/{saved_filename}",
            "width": width,
            "height": height,
            "format": image_format,
            "mode": image_mode,
            "size_bytes": len(contents),
        },
        "quality": {
            "status": "warning" if warnings else "good",
            "messages": warnings,
        },
    }
