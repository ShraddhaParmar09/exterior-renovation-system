from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routes.projects import router as projects_router
from app.database import Base, engine
from app.models.project import Project, Region
from app.routes.regions import router as regions_router

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Exterior Renovation System",
    description="AI-Based Exterior House Renovation & Cost Estimation System",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects_router)
app.include_router(regions_router)

app.mount(
    "/uploads",
    StaticFiles(directory="uploads"),
    name="uploads"
)

@app.get("/")
def read_root():
    return {"message": "Exterior Renovation System API is running"}