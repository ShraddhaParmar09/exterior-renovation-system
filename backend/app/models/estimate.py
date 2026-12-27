
from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    JSON,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Estimate(Base):
    __tablename__ = "estimates"

    estimate_id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
    )

    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.project_id"),
        nullable=False,
    )

    design_version_id: Mapped[str] = mapped_column(
        String(36),
        nullable=False,
    )

    total_area: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    required_quantities: Mapped[list] = mapped_column(
        JSON,
        nullable=False,
    )

    material_costs: Mapped[list] = mapped_column(
        JSON,
        nullable=False,
    )

    labour_costs: Mapped[list] = mapped_column(
        JSON,
        nullable=False,
    )

    settings: Mapped[list] = mapped_column(
        JSON,
        nullable=False,
    )

    result_data: Mapped[dict] = mapped_column(
        JSON,
        nullable=False,
    )

    total_material_cost: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    total_labour_cost: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    grand_total: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    __table_args__ = (
        ForeignKeyConstraint(
            ["design_version_id", "project_id"],
            [
                "design_versions.design_version_id",
                "design_versions.project_id",
            ],
            name="fk_estimate_design_version",
        ),
        UniqueConstraint(
            "project_id",
            "design_version_id",
            name="uq_estimate_project_design",
        ),
    )
