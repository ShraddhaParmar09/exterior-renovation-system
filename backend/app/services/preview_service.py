
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance
from sqlalchemy.orm import Session

from app.models.project import Project, Region
from app.models.design import DesignVersion, MaterialAssignment
from app.models.estimate import Estimate


BACKEND_DIR = Path(__file__).resolve().parents[2]
UPLOAD_DIR = BACKEND_DIR / "uploads"
MASK_DIR = BACKEND_DIR / "masks"
GENERATED_DIR = BACKEND_DIR / "generated"

GENERATED_DIR.mkdir(parents=True, exist_ok=True)


TEXTURE_STYLES = {
    "exterior-paint": ("#d8d0c0", "paint"),
    "textured-paint": ("#c5ad8c", "dots"),
    "natural-stone": ("#918879", "diagonal"),
    "manufactured-stone": ("#92918c", "blocks"),
    "exterior-tiles": ("#a7a7a2", "grid"),
    "porcelain-tiles": ("#c9bda8", "grid"),
    "sand-texture": ("#c7b18d", "dots"),
    "granular-texture": ("#99958d", "grain"),
    "clear-glass": ("#b8dce5", "glass"),
    "tinted-glass": ("#527b80", "glass"),
    "metal-railing": ("#777b80", "vertical"),
    "steel-railing": ("#555960", "vertical"),
    "decorative-panels": ("#c5b69d", "panels"),
    "wood-look-panels": ("#9c7655", "wood"),
}


def _resolve_mask_path(mask_path: str) -> Path:
    """
    Convert the saved mask URL into its actual filesystem path.
    Example:
    /masks/project-id/R1.png
    becomes:
    backend/masks/project-id/R1.png
    """

    normalized_path = mask_path.replace("\\", "/")

    mask_url_prefix = "/masks/"

    if normalized_path.startswith(mask_url_prefix):
        relative_path = Path(
            normalized_path[len(mask_url_prefix):]
        )

        resolved_path = (
            MASK_DIR / relative_path
        ).resolve()

        if not resolved_path.is_relative_to(MASK_DIR.resolve()):
            raise ValueError("Invalid region mask path.")

        return resolved_path

    path = Path(mask_path)

    if path.is_absolute():
        return path

    return (BACKEND_DIR / path).resolve()


def _create_texture(
    size: tuple[int, int],
    texture_slug: str,
) -> Image.Image:
    width, height = size

    colour, pattern = TEXTURE_STYLES.get(
        texture_slug,
        ("#b5b0a5", "paint"),
    )

    texture = Image.new("RGB", size, colour)
    draw = ImageDraw.Draw(texture)

    if pattern == "dots":
        for y in range(0, height, 12):
            for x in range(0, width, 12):
                draw.ellipse(
                    (x, y, x + 2, y + 2),
                    fill="#ffffff",
                )

    elif pattern == "grain":
        for y in range(0, height, 9):
            for x in range(0, width, 9):
                draw.point((x, y), fill="#e1ded8")

    elif pattern == "diagonal":
        for offset in range(-height, width, 18):
            draw.line(
                (offset, 0, offset + height, height),
                fill="#b4a99a",
                width=2,
            )

    elif pattern == "blocks":
        for y in range(0, height, 24):
            draw.line(
                (0, y, width, y),
                fill="#d0cbc2",
                width=2,
            )

            row_offset = 0 if (y // 24) % 2 == 0 else 16

            for x in range(row_offset, width, 32):
                draw.line(
                    (x, y, x, min(y + 24, height)),
                    fill="#d0cbc2",
                    width=2,
                )

    elif pattern == "grid":
        for x in range(0, width, 24):
            draw.line(
                (x, 0, x, height),
                fill="#e5e0d8",
                width=2,
            )

        for y in range(0, height, 24):
            draw.line(
                (0, y, width, y),
                fill="#e5e0d8",
                width=2,
            )

    elif pattern == "glass":
        for x in range(0, width, 40):
            draw.line(
                (x, 0, x + 25, height),
                fill="#e6f5f8",
                width=3,
            )

    elif pattern == "vertical":
        for x in range(0, width, 12):
            draw.line(
                (x, 0, x, height),
                fill="#c0c2c4",
                width=2,
            )

    elif pattern == "panels":
        for x in range(0, width, 36):
            draw.line(
                (x, 0, x, height),
                fill="#e2d7c5",
                width=2,
            )

        for y in range(0, height, 36):
            draw.line(
                (0, y, width, y),
                fill="#e2d7c5",
                width=2,
            )

    elif pattern == "wood":
        for y in range(0, height, 14):
            draw.line(
                (0, y, width, y),
                fill="#c3a17e",
                width=2,
            )

    return texture


def _apply_material(
    original: Image.Image,
    current_image: Image.Image,
    mask: Image.Image,
    texture_slug: str,
) -> Image.Image:
    texture = _create_texture(
        original.size,
        texture_slug,
    )

    original_gray = original.convert("L")

    shaded_texture = ImageEnhance.Brightness(
        texture
    ).enhance(0.85)

    shaded_texture = Image.composite(
        shaded_texture,
        texture,
        original_gray,
    )

    blended = Image.blend(
        original,
        shaded_texture,
        0.55,
    )

    return Image.composite(
        blended,
        current_image,
        mask,
    )


def generate_design_preview(
    db: Session,
    project_id: str,
    design_version_id: str,
) -> dict:
    project = db.query(Project).filter(
        Project.project_id == project_id
    ).first()

    if project is None:
        raise ValueError("Project not found.")

    design_version = db.query(DesignVersion).filter(
        DesignVersion.design_version_id == design_version_id,
        DesignVersion.project_id == project_id,
    ).first()

    if design_version is None:
        raise ValueError(
            "Design version not found in this project."
        )

    original_path = UPLOAD_DIR / project.image_filename

    if not original_path.is_file():
        raise ValueError(
            "Original house photograph was not found."
        )

    assignments = (
        db.query(MaterialAssignment)
        .filter(
            MaterialAssignment.project_id == project_id,
            MaterialAssignment.design_version_id == design_version_id,
        )
        .order_by(MaterialAssignment.region_id)
        .all()
    )

    if not assignments:
        raise ValueError(
            "No materials have been assigned in this design version. "
            "Please assign at least one material before generating a preview."
        )

    try:
        with Image.open(original_path) as source_image:
            original = source_image.convert("RGB")

    except Exception as error:
        raise ValueError(
            f"Unable to open the original house photograph: {error}"
        )

    output_image = original.copy()
    material_summary = []

    for assignment in assignments:
        region = db.query(Region).filter(
            Region.project_id == project_id,
            Region.region_id == assignment.region_id,
        ).first()

        if region is None:
            raise ValueError(
                f"Region {assignment.region_id} was not found."
            )

        if not region.is_confirmed:
            raise ValueError(
                f"Region {assignment.region_id} is not confirmed."
            )

        if not region.mask_path:
            raise ValueError(
                f"A saved mask is missing for region "
                f"{assignment.region_id}."
            )

        mask_path = _resolve_mask_path(region.mask_path)

        if not mask_path.is_file():
            raise ValueError(
                f"Mask file for region {assignment.region_id} "
                f"was not found at {mask_path}."
            )

        try:
            with Image.open(mask_path) as mask_image:
                mask = mask_image.convert("L")

            if mask.size != original.size:
                raise ValueError(
                    f"Mask dimensions do not match the original "
                    f"photograph for region {assignment.region_id}."
                )

        except ValueError:
            raise

        except Exception as error:
            raise ValueError(
                f"Unable to read the mask for region "
                f"{assignment.region_id}: {error}"
            )

        output_image = _apply_material(
            original=original,
            current_image=output_image,
            mask=mask,
            texture_slug=assignment.texture_preview_snapshot,
        )

        material_summary.append({
            "region_id": assignment.region_id,
            "region_type": region.region_type,
            "material_name": assignment.material_name_snapshot,
            "category": assignment.category_snapshot,
            "texture_preview": assignment.texture_preview_snapshot,
        })

    output_directory = GENERATED_DIR / project_id
    output_directory.mkdir(parents=True, exist_ok=True)

    output_filename = f"{design_version_id}.png"
    output_path = output_directory / output_filename

    output_image.save(
        output_path,
        format="PNG",
    )

    generated_image_url = (
        f"/generated/{project_id}/{output_filename}"
    )

    project.redesigned_image_url = generated_image_url

    has_saved_estimate = (
        db.query(Estimate.estimate_id)
        .filter(Estimate.project_id == project_id)
        .first()
        is not None
    )

    if project.status != "Estimated" and not has_saved_estimate:
        project.status = "Preview Generated"

    try:
        db.commit()
        db.refresh(project)
    except Exception:
        db.rollback()
        raise

    return {
        "project_id": project_id,
        "design_version_id": design_version_id,
        "design_version_name": design_version.name,
        "original_image_url": project.image_url,
        "generated_image_url": generated_image_url,
        "total_assigned_regions": len(material_summary),
        "materials": material_summary,
        "preview_notice": (
            "This is a visual material-overlay approximation. "
            "It is not a physically accurate renovation rendering "
            "or a construction-ready drawing."
        ),
    }
