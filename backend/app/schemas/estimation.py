from typing import Literal

from pydantic import BaseModel, Field


class MaterialQuantitySettings(BaseModel):
    region_id: str = Field(
        min_length=1,
        max_length=50,
    )

    coverage_per_unit: float | None = Field(
        default=None,
        gt=0,
    )

    wastage_percentage: float | None = Field(
        default=None,
        ge=0,
        le=100,
    )

    coats: int | None = Field(
        default=None,
        ge=1,
    )

    tile_width_ft: float | None = Field(
        default=None,
        gt=0,
    )

    tile_height_ft: float | None = Field(
        default=None,
        gt=0,
    )

    railing_allowance_ft: float | None = Field(
        default=None,
        ge=0,
    )

    material_rate: float | None = Field(
        default=None,
        ge=0,
    )

    labour_rate: float | None = Field(
        default=None,
        ge=0,
    )

    labour_method: Literal["area", "quantity"] | None = None


class EstimationRequest(BaseModel):
    settings: list[MaterialQuantitySettings] = Field(
        default_factory=list,
    )