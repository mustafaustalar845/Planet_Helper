"""Leaf photo case, expert review, history, and media purge ORM models."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DiseaseDiagnosis(Base):
    """Private leaf photo case and automated D1-D6 screening outcome."""

    __tablename__ = "disease_diagnoses"
    __table_args__ = (UniqueConstraint("owner_id", "submission_key", name="uq_case_owner_idem"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plant_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("plants.id", ondelete="CASCADE"), index=True, nullable=False
    )
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    submission_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    image_path: Mapped[str] = mapped_column(String(255), nullable=False)
    photo_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    last_photo_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)
    outcome_rule: Mapped[str] = mapped_column(String(10), nullable=False)
    outcome_code: Mapped[str] = mapped_column(String(32), nullable=False)
    model_version: Mapped[str | None] = mapped_column(String(64), nullable=True)
    predicted_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_shared_with_expert: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    review_status: Mapped[str] = mapped_column(String(32), nullable=False, default="not_requested")
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)

    plant: Mapped["Plant"] = relationship(back_populates="diagnoses")  # type: ignore[name-defined]
    reviews: Mapped[list["ExpertReview"]] = relationship(
        back_populates="diagnosis", cascade="all, delete-orphan"
    )
    history_events: Mapped[list["ReviewHistoryEvent"]] = relationship(
        back_populates="diagnosis", cascade="all, delete-orphan"
    )


class ExpertReview(Base):
    """Expert observation or clarification request for a shared photo case."""

    __tablename__ = "expert_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    diagnosis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("disease_diagnoses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    expert_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    decision: Mapped[str] = mapped_column(String(32), nullable=False)
    observation_text: Mapped[str] = mapped_column(Text, nullable=False)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)

    diagnosis: Mapped["DiseaseDiagnosis"] = relationship(back_populates="reviews")


class ReviewHistoryEvent(Base):
    """Timeline entry for share requests, expert replies, and photo replacements."""

    __tablename__ = "review_history_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    diagnosis_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("disease_diagnoses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    text: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_utcnow)

    diagnosis: Mapped["DiseaseDiagnosis"] = relationship(back_populates="history_events")


class MediaPurgeQueue(Base):
    """Scheduled physical deletion queue for revoked/deleted case photos (NFR-05)."""

    __tablename__ = "media_purge_queue"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    file_path: Mapped[str] = mapped_column(String(255), nullable=False)
    purge_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    purged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
