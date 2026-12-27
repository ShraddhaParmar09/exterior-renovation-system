
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import Base, SessionLocal, engine
from app.models.project import Project, Region
from app.models.material import Material
from app.models.design import DesignVersion, MaterialAssignment

from app.routes.projects import router as projects_router
from app.routes.regions import router as regions_router
from app.routes.materials import router as materials_router
from app.routes.designs import router as designs_router
from app.routes.previews import router as previews_router
from app.routes.estimations import router as estimations_router

from app.services.material_service import seed_material_catalogue


Base.metadata.create_all(bind=engine)

BACKEND_DIR = Path(__file__).resolve().parents[1]

MASK_DIR = BACKEND_DIR / "masks"
UPLOAD_DIR = BACKEND_DIR / "uploads"
GENERATED_DIR = BACKEND_DIR / "generated"

MASK_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
GENERATED_DIR.mkdir(parents=True, exist_ok=True)


app = FastAPI(
    title="Exterior Renovation System",
    description="AI-Based Exterior House Renovation & Cost Estimation System",
    version="1.0.0",
)


@app.on_event("startup")
def initialize_material_catalogue():
    db = SessionLocal()

    try:
        seed_material_catalogue(db)
    finally:
        db.close()


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(projects_router)
app.include_router(regions_router)
app.include_router(materials_router)
app.include_router(designs_router)
app.include_router(previews_router)
app.include_router(estimations_router)


app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads",
)

app.mount(
    "/masks",
    StaticFiles(directory=str(MASK_DIR)),
    name="masks",
)

app.mount(
    "/generated",
    StaticFiles(directory=str(GENERATED_DIR)),
    name="generated",
)


@app.get("/")
def read_root():
    return {
        "message": "Exterior Renovation System API is running"
    }
