
from sqlalchemy.orm import Session

from app.models.material import Material


SAMPLE_MATERIALS = [
    {
        "material_id": "MAT-PAINT-001",
        "name": "Weatherproof Exterior Paint",
        "category": "Paint",
        "description": "Durable exterior paint designed to protect walls against weather exposure.",
        "unit": "litre",
        "coverage_per_unit": 50.0,
        "material_rate": 450.0,
        "labour_rate": 18.0,
        "wastage_percentage": 5.0,
        "texture_preview": "exterior-paint",
    },
    {
        "material_id": "MAT-PAINT-002",
        "name": "Premium Textured Paint",
        "category": "Paint",
        "description": "Decorative exterior paint with a subtle textured finish.",
        "unit": "litre",
        "coverage_per_unit": 35.0,
        "material_rate": 650.0,
        "labour_rate": 25.0,
        "wastage_percentage": 7.0,
        "texture_preview": "textured-paint",
    },
    {
        "material_id": "MAT-STONE-001",
        "name": "Natural Stone Cladding",
        "category": "Stone Cladding",
        "description": "Natural stone finish suitable for exterior feature walls.",
        "unit": "sq ft",
        "coverage_per_unit": 1.0,
        "material_rate": 180.0,
        "labour_rate": 90.0,
        "wastage_percentage": 10.0,
        "texture_preview": "natural-stone",
    },
    {
        "material_id": "MAT-STONE-002",
        "name": "Manufactured Stone Cladding",
        "category": "Stone Cladding",
        "description": "Manufactured stone panels offering a decorative masonry appearance.",
        "unit": "sq ft",
        "coverage_per_unit": 1.0,
        "material_rate": 130.0,
        "labour_rate": 75.0,
        "wastage_percentage": 8.0,
        "texture_preview": "manufactured-stone",
    },
    {
        "material_id": "MAT-TILE-001",
        "name": "Exterior Wall Tiles",
        "category": "Tiles",
        "description": "Weather-resistant tiles suitable for exterior wall applications.",
        "unit": "sq ft",
        "coverage_per_unit": 1.0,
        "material_rate": 95.0,
        "labour_rate": 55.0,
        "wastage_percentage": 8.0,
        "texture_preview": "exterior-tiles",
    },
    {
        "material_id": "MAT-TILE-002",
        "name": "Stone-Look Porcelain Tiles",
        "category": "Tiles",
        "description": "Porcelain tiles with a natural stone appearance for exterior surfaces.",
        "unit": "sq ft",
        "coverage_per_unit": 1.0,
        "material_rate": 145.0,
        "labour_rate": 65.0,
        "wastage_percentage": 10.0,
        "texture_preview": "porcelain-tiles",
    },
    {
        "material_id": "MAT-TEXTURE-001",
        "name": "Sand Texture Finish",
        "category": "Texture Finish",
        "description": "Decorative sand-textured coating for exterior walls.",
        "unit": "kg",
        "coverage_per_unit": 35.0,
        "material_rate": 75.0,
        "labour_rate": 30.0,
        "wastage_percentage": 8.0,
        "texture_preview": "sand-texture",
    },
    {
        "material_id": "MAT-TEXTURE-002",
        "name": "Granular Texture Finish",
        "category": "Texture Finish",
        "description": "Granular decorative finish providing a distinctive exterior wall surface.",
        "unit": "kg",
        "coverage_per_unit": 25.0,
        "material_rate": 110.0,
        "labour_rate": 40.0,
        "wastage_percentage": 10.0,
        "texture_preview": "granular-texture",
    },
    {
        "material_id": "MAT-GLASS-001",
        "name": "Clear Tempered Glass Railing",
        "category": "Glass Railing",
        "description": "Clear tempered glass railing for balconies and exterior edges.",
        "unit": "running ft",
        "coverage_per_unit": None,
        "material_rate": 950.0,
        "labour_rate": 250.0,
        "wastage_percentage": 5.0,
        "texture_preview": "clear-glass",
    },
    {
        "material_id": "MAT-GLASS-002",
        "name": "Tinted Glass Railing",
        "category": "Glass Railing",
        "description": "Tinted tempered glass railing for a modern exterior appearance.",
        "unit": "running ft",
        "coverage_per_unit": None,
        "material_rate": 1150.0,
        "labour_rate": 275.0,
        "wastage_percentage": 5.0,
        "texture_preview": "tinted-glass",
    },
    {
        "material_id": "MAT-METAL-001",
        "name": "Powder-Coated Metal Railing",
        "category": "Metal Railing",
        "description": "Weather-resistant metal railing with a powder-coated finish.",
        "unit": "running ft",
        "coverage_per_unit": None,
        "material_rate": 550.0,
        "labour_rate": 180.0,
        "wastage_percentage": 5.0,
        "texture_preview": "metal-railing",
    },
    {
        "material_id": "MAT-METAL-002",
        "name": "Decorative Steel Railing",
        "category": "Metal Railing",
        "description": "Decorative steel railing suitable for balconies and exterior boundaries.",
        "unit": "running ft",
        "coverage_per_unit": None,
        "material_rate": 750.0,
        "labour_rate": 220.0,
        "wastage_percentage": 7.0,
        "texture_preview": "steel-railing",
    },
    {
        "material_id": "MAT-PANEL-001",
        "name": "Exterior Decorative Panels",
        "category": "Panels",
        "description": "Decorative exterior panels for modern facade applications.",
        "unit": "sq ft",
        "coverage_per_unit": 1.0,
        "material_rate": 160.0,
        "labour_rate": 65.0,
        "wastage_percentage": 8.0,
        "texture_preview": "decorative-panels",
    },
    {
        "material_id": "MAT-PANEL-002",
        "name": "Wood-Look Exterior Panels",
        "category": "Panels",
        "description": "Weather-resistant panels with a wood-inspired decorative finish.",
        "unit": "sq ft",
        "coverage_per_unit": 1.0,
        "material_rate": 210.0,
        "labour_rate": 75.0,
        "wastage_percentage": 10.0,
        "texture_preview": "wood-look-panels",
    },
]


def seed_material_catalogue(db: Session):
    existing_ids = {
        material_id
        for (material_id,) in db.query(
            Material.material_id
        ).all()
    }

    new_materials = [
        Material(**material_data)
        for material_data in SAMPLE_MATERIALS
        if material_data["material_id"] not in existing_ids
    ]

    if new_materials:
        db.add_all(new_materials)
        db.commit()


def get_materials(
    db: Session,
    category: str | None = None,
):
    query = db.query(Material)

    if category:
        query = query.filter(
            Material.category == category
        )

    return query.order_by(
        Material.category,
        Material.name,
    ).all()
