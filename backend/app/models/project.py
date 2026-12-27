
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Project(Base):
    __tablename__ = "projects"

    project_id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
    )

    project_name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
        default="Untitled Project",
    )

    image_filename: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    image_url: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
    )

    image_width: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    image_height: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    redesigned_image_url: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="Uploaded",
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
    )


class Region(Base):
    __tablename__ = "regions"

    region_id: Mapped[str] = mapped_column(
        String(50),
        primary_key=True,
    )

    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.project_id"),
        primary_key=True,
        nullable=False,
    )

    region_type: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    polygon_coordinates: Mapped[list] = mapped_column(
        JSON,
        nullable=False,
    )

    estimated_dimensions: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
    )

    is_confirmed: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )

    mask_path: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )
