
from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    project_name: str = Field(
        default="Untitled Project",
        min_length=1,
        max_length=150,
    )


class ProjectUpdate(BaseModel):
    project_name: str = Field(
        min_length=1,
        max_length=150,
    )
