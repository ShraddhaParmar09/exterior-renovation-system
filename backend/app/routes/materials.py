
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.material import Material
from app.services.material_service import get_materials


router = APIRouter(
    prefix="/api/materials",
    tags=["Materials"],
)


def serialize_material(material: Material):
    return {
        "material_id": material.material_id,
        "name": material.name,
        "category": material.category,
        "description": material.description,
        "unit": material.unit,
        "coverage_per_unit": material.coverage_per_unit,
        "material_rate": material.material_rate,
        "labour_rate": material.labour_rate,
        "wastage_percentage": material.wastage_percentage,
        "texture_preview": material.texture_preview,
        "rate_type": "Illustrative sample rate",
    }


@router.get("/")
def list_materials(
    category: str | None = None,
    db: Session = Depends(get_db),
):
    materials = get_materials(
        db=db,
        category=category,
    )

    return {
        "total_materials": len(materials),
        "materials": [
            serialize_material(material)
            for material in materials
        ],
    }


@router.get("/{material_id}")
def get_material(
    material_id: str,
    db: Session = Depends(get_db),
):
    material = db.query(Material).filter(
        Material.material_id == material_id
    ).first()

    if material is None:
        raise HTTPException(
            status_code=404,
            detail="Material not found.",
        )

    return serialize_material(material)
