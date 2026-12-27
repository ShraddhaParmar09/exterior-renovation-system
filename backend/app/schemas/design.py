
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DesignVersionCreate(BaseModel):
    name: str = Field(
        min_length=1,
        max_length=100,
    )


class DesignVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    design_version_id: str
    project_id: str
    version_number: int
    name: str
    created_at: datetime


class DesignVersionsResponse(BaseModel):
    project_id: str
    total_versions: int
    versions: list[DesignVersionResponse]


class MaterialAssignmentCreate(BaseModel):
    material_id: str = Field(
        min_length=1,
        max_length=50,
    )


class MaterialAssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    assignment_id: str
    project_id: str
    region_id: str
    design_version_id: str
    material_id: str

    material_name_snapshot: str
    category_snapshot: str
    unit_snapshot: str

    material_rate_snapshot: float
    labour_rate_snapshot: float
    coverage_per_unit_snapshot: float | None
    wastage_percentage_snapshot: float
    texture_preview_snapshot: str

    created_at: datetime
    updated_at: datetime


class MaterialAssignmentsResponse(BaseModel):
    project_id: str
    design_version_id: str
    total_assignments: int
    assignments: list[MaterialAssignmentResponse]
