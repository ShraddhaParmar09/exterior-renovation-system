
from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class DesignVersion(Base):
    __tablename__ = "design_versions"

    design_version_id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
    )

    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.project_id"),
        nullable=False,
    )

    version_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "version_number",
            name="uq_design_version_project_number",
        ),
        UniqueConstraint(
            "design_version_id",
            "project_id",
            name="uq_design_version_id_project",
        ),
    )


class MaterialAssignment(Base):
    __tablename__ = "material_assignments"

    assignment_id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
    )

    project_id: Mapped[str] = mapped_column(
        String(36),
        nullable=False,
    )

    region_id: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    design_version_id: Mapped[str] = mapped_column(
        String(36),
        nullable=False,
    )

    material_id: Mapped[str] = mapped_column(
        String(50),
        ForeignKey("materials.material_id"),
        nullable=False,
    )

    # Material details saved as a snapshot.
    material_name_snapshot: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    category_snapshot: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    unit_snapshot: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    material_rate_snapshot: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    labour_rate_snapshot: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    coverage_per_unit_snapshot: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    wastage_percentage_snapshot: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    texture_preview_snapshot: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    created_at: Mapped[DateTime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[DateTime] = mapped_column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    __table_args__ = (
        ForeignKeyConstraint(
            ["region_id", "project_id"],
            ["regions.region_id", "regions.project_id"],
            name="fk_assignment_region",
        ),
        ForeignKeyConstraint(
            ["design_version_id", "project_id"],
            [
                "design_versions.design_version_id",
                "design_versions.project_id",
            ],
            name="fk_assignment_design_version",
        ),
        UniqueConstraint(
            "design_version_id",
            "project_id",
            "region_id",
            name="uq_assignment_region_version",
        ),
    )
