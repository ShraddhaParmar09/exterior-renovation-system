from pydantic import BaseModel, Field


class RegionCreate(BaseModel):
    region_id: str = Field(min_length=1, max_length=50)
    region_type: str = Field(min_length=1, max_length=100)
    polygon_coordinates: list[float] = Field(min_length=6)
    estimated_dimensions: dict | None = None


class RegionsSaveRequest(BaseModel):
    regions: list[RegionCreate] = Field(min_length=1)
    is_confirmed: bool
