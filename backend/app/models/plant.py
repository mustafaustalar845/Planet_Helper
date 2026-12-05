"""Species metadata, plant inventory, and care event ORM models."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SpeciesMetadata(Base):
    """Approved botanical species reference and external API cache."""

    __tablename__ = "species_metadata"

    species_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    external_api_id: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    common_name_tr: Mapped[str] = mapped_column(String(120), nullable=False)
    common_name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    scientific_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    default_watering_days: Mapped[int] = mapped_column(Integer, nullable=False)
    sunlight_requirement: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_screening_supported: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cached_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Plant(Base):
    """Owner's tracked indoor or outdoor plant."""

    __tablename__ = "plants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    species_id: Mapped[str] = mapped_column(String(64), nullable=False, default="unknown")
    name: Mapped[str] = mapped_column(String(40), nullable=False)
    location: Mapped[str] = mapped_column(String(20), nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    watering_interval_days: Mapped[int] = mapped_column(Integer, nullable=False)
    interval_source: Mapped[str] = mapped_column(String(20), nullable=False)
    fertilize_every_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    repot_every_months: Mapped[int | None] = mapped_column(Integer, nullable=True)
    note: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    photo_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    last_watered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_fertilized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_repotted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )

    owner: Mapped["User"] = relationship(back_populates="plants")  # type: ignore[name-defined]
    care_events: Mapped[list["CareEvent"]] = relationship(
        back_populates="plant", cascade="all, delete-orphan"
    )
    diagnoses: Mapped[list["DiseaseDiagnosis"]] = relationship(  # type: ignore[name-defined]
        back_populates="plant", cascade="all, delete-orphan"
    )


class CareEvent(Base):
    """Idempotent care log (watering, fertilizing, repotting)."""

    __tablename__ = "care_events"
    __table_args__ = (UniqueConstraint("owner_id", "idempotency_key", name="uq_care_owner_idem"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plant_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("plants.id", ondelete="CASCADE"), index=True, nullable=False
    )
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    event_type: Mapped[str] = mapped_column(String(20), nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)

    plant: Mapped["Plant"] = relationship(back_populates="care_events")
