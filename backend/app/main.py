
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import Base, SessionLocal, engine
from app.models.project import Project, Region
from app.models.material import Material
from app.models.design import DesignVersion, MaterialAssignment
from app.models.estimate import Estimate

from app.routes.projects import router as projects_router
from app.routes.regions import router as regions_router
from app.routes.materials import router as materials_router
from app.routes.designs import router as designs_router
from app.routes.previews import router as previews_router
from app.routes.estimations import router as estimations_router
from app.routes.reports import router as reports_router

from app.services.material_service import seed_material_catalogue
from app.migrations import migrate_projects_table


# Run safe database migrations before creating or using tables.
migrate_projects_table()

# Create any new tables that do not already exist.
Base.metadata.create_all(bind=engine)


BACKEND_DIR = Path(__file__).resolve().parents[1]

MASK_DIR = BACKEND_DIR / "masks"
UPLOAD_DIR = BACKEND_DIR / "uploads"
GENERATED_DIR = BACKEND_DIR / "generated"
REPORT_DIR = BACKEND_DIR / "reports"

MASK_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
GENERATED_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)


app = FastAPI(
    title="Exterior Renovation System",
    description="AI-Based Exterior House Renovation and Cost Estimation System",
    version="1.0.0",
)


@app.on_event("startup")
def startup_event():
    db = SessionLocal()

    try:
        seed_material_catalogue(db)
    finally:
        db.close()


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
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
app.include_router(reports_router)


app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/masks", StaticFiles(directory=MASK_DIR), name="masks")
app.mount("/generated", StaticFiles(directory=GENERATED_DIR), name="generated")


@app.get("/")
def root():
    return {
        "message": "Exterior Renovation System backend is running"
    }
