
import io
import uuid
from pathlib import Path

import numpy as np
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from PIL import Image, ImageStat, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.project import Project
from app.schemas.project import ProjectUpdate


router = APIRouter(prefix="/api/projects", tags=["Projects"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024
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


def serialize_project(project: Project) -> dict:
    """Convert a project database record into an API response."""
    return {
        "project_id": project.project_id,
        "project_name": project.project_name,
        "created_at": (
            project.created_at.isoformat()
            if project.created_at
            else None
        ),
        "image": {
            "filename": project.image_filename,
            "image_url": project.image_url,
            "width": project.image_width,
            "height": project.image_height,
        },
        "redesigned_image_url": project.redesigned_image_url,
        "status": project.status,
    }


@router.post("/upload")
async def upload_house_image(
    file: UploadFile | None = File(default=None),
    project_name: str = Form(default="Untitled Project"),
    db: Session = Depends(get_db),
):
    if file is None:
        raise HTTPException(
            status_code=400,
            detail="Please select an image to upload.",
        )

    project_name = project_name.strip()

    if not project_name:
        raise HTTPException(
            status_code=400,
            detail="Project name cannot be empty.",
        )

    if len(project_name) > 150:
        raise HTTPException(
            status_code=400,
            detail="Project name cannot exceed 150 characters.",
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

    db_project = Project(
        project_id=project_id,
        project_name=project_name,
        image_filename=saved_filename,
        image_url=f"/uploads/{saved_filename}",
        image_width=width,
        image_height=height,
        status="Uploaded",
    )

    try:
        db.add(db_project)
        db.commit()
        db.refresh(db_project)
    except Exception:
        db.rollback()
        if save_path.exists():
            save_path.unlink()
        raise HTTPException(
            status_code=500,
            detail="Unable to save the project. Please try again.",
        )

    return {
        "message": "House image uploaded successfully.",
        "project_id": project_id,
        "project_name": db_project.project_name,
        "created_at": db_project.created_at.isoformat(),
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


@router.get("/")
def get_projects(db: Session = Depends(get_db)):
    """Return all saved projects, newest first."""
    projects = (
        db.query(Project)
        .order_by(Project.created_at.desc())
        .all()
    )

    return {
        "total_projects": len(projects),
        "projects": [
            serialize_project(project)
            for project in projects
        ],
    }


@router.get("/{project_id}")
def get_project(
    project_id: str,
    db: Session = Depends(get_db),
):
    """Return details of one saved project."""
    project = (
        db.query(Project)
        .filter(Project.project_id == project_id)
        .first()
    )

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found.",
        )

    return serialize_project(project)


@router.put("/{project_id}")
def update_project(
    project_id: str,
    request: ProjectUpdate,
    db: Session = Depends(get_db),
):
    """Update the name of an existing project."""
    project = (
        db.query(Project)
        .filter(Project.project_id == project_id)
        .first()
    )

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found.",
        )

    project_name = request.project_name.strip()

    if not project_name:
        raise HTTPException(
            status_code=400,
            detail="Project name cannot be empty.",
        )

    project.project_name = project_name

    try:
        db.commit()
        db.refresh(project)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to update the project.",
        )

    return {
        "message": "Project updated successfully.",
        "project": serialize_project(project),
    }
