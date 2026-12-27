
from sqlalchemy import Float, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Material(Base):
    __tablename__ = "materials"

    material_id: Mapped[str] = mapped_column(
        String(50),
        primary_key=True,
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    category: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    unit: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    coverage_per_unit: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    material_rate: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    labour_rate: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    wastage_percentage: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    texture_preview: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )
