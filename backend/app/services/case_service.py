"""Private leaf photo case management, screening orchestration, and 24h purge queue."""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.security import ensure_utc
from app.integrations import ml_screening
from app.integrations.image_sanitizer import (
    delete_private_file,
    resolve_private_file,
    sanitize_image_bytes,
    save_private_jpeg,
)
from app.integrations.plant_provider import plant_metadata_provider
from app.models.case import DiseaseDiagnosis, MediaPurgeQueue, ReviewHistoryEvent
from app.models.plant import Plant
from app.models.user import User
from app.schemas.case import (
    CaseOutcomeOut,
    CaseOut,
    CaseReviewOut,
    ReviewHistoryItemOut,
    ReviewRequestCreate,
)
from app.services.plant_service import get_owned_plant

PURGE_DELAY = timedelta(hours=24)


def _to_ms(dt: datetime) -> int:
    return int(ensure_utc(dt).timestamp() * 1000)


def to_case_out(case: DiseaseDiagnosis, plant: Plant, *, duplicate: bool = False) -> CaseOut:
    """Serialize DiseaseDiagnosis ORM instance to frontend-compatible CaseOut."""
    history = [
        ReviewHistoryItemOut(
            type=ev.event_type,
            at=_to_ms(ev.created_at),
            by=ev.actor_name,
            note=ev.note,
            text=ev.text,
        )
        for ev in sorted(case.history_events, key=lambda e: (e.created_at, e.id))
    ]
    return CaseOut(
        id=case.id,
        plantId=case.plant_id,
        plantName=plant.name,
        plantArchived=plant.is_archived,
        speciesId=plant.species_id,
        location=plant.location,
        createdAt=_to_ms(case.created_at),
        photoCount=case.photo_count,
        lastPhotoAt=_to_ms(case.last_photo_at),
        outcome=CaseOutcomeOut(
            rule=case.outcome_rule,
            code=case.outcome_code,
            at=_to_ms(case.last_photo_at),
            modelVersion=case.model_version,
            label=case.predicted_label,
        ),
        review=CaseReviewOut(status=case.review_status, history=history),
        duplicate=duplicate,
    )


def get_owned_case(db: Session, owner: User, case_id: int) -> tuple[DiseaseDiagnosis, Plant]:
    """Fetch a non-deleted case owned by `owner`; return 404 otherwise."""
    case = (
        db.query(DiseaseDiagnosis)
        .filter(
            DiseaseDiagnosis.id == case_id,
            DiseaseDiagnosis.owner_id == owner.id,
            DiseaseDiagnosis.is_deleted.is_(False),
        )
        .first()
    )
    if case is None:
        raise AppError(code="not_found", status_code=404)
    plant = get_owned_plant(db, owner, case.plant_id)
    return case, plant


def run_due_purges(db: Session, now: datetime | None = None) -> int:
    """Physically delete any queued media files whose 24h retention window has elapsed."""
    now_dt = ensure_utc(now or datetime.now(timezone.utc))
    pending = db.query(MediaPurgeQueue).filter(MediaPurgeQueue.purged.is_(False)).all()
    purged_count = 0
    for item in pending:
        if ensure_utc(item.purge_at) <= now_dt:
            delete_private_file(item.file_path)
            item.purged = True
            purged_count += 1
    if purged_count:
        db.commit()
    return purged_count


def _evaluate_screening(
    db: Session,
    species_id: str,
    jpeg_bytes: bytes,
    width: int,
    height: int,
    brightness: float,
) -> tuple[str, str, str | None, str | None]:
    species = plant_metadata_provider.get_species_details(db, species_id)
    species_supported = bool(species and species.is_screening_supported)
    result = ml_screening.screening_strategy.predict(
        image_bytes=jpeg_bytes,
        species_id=species_id,
        width=width,
        height=height,
        brightness=brightness,
        species_supported=species_supported,
    )
    rule, code = ml_screening.decide_screening(
        file_valid=True,
        image_usable=result.image_usable,
        species_supported=result.species_supported,
        model_ready=result.model_ready,
        result_adequate=result.result_adequate,
    )
    return rule, code, result.model_version, result.label


def list_cases(db: Session, owner: User) -> list[CaseOut]:
    run_due_purges(db)
    rows = (
        db.query(DiseaseDiagnosis)
        .filter(DiseaseDiagnosis.owner_id == owner.id, DiseaseDiagnosis.is_deleted.is_(False))
        .order_by(DiseaseDiagnosis.created_at.desc(), DiseaseDiagnosis.id.desc())
        .all()
    )
    result: list[CaseOut] = []
    for c in rows:
        plant = db.get(Plant, c.plant_id)
        if plant is not None:
            result.append(to_case_out(c, plant))
    return result


def get_case(db: Session, owner: User, case_id: int) -> CaseOut:
    run_due_purges(db)
    case, plant = get_owned_case(db, owner, case_id)
    return to_case_out(case, plant)


def get_case_photo_bytes(db: Session, owner: User, case_id: int) -> bytes:
    case, _ = get_owned_case(db, owner, case_id)
    path = resolve_private_file(case.image_path)
    if path is None:
        raise AppError(code="not_found", status_code=404)
    return path.read_bytes()


def create_case(
    db: Session,
    owner: User,
    plant_id: int,
    raw_bytes: bytes,
    submission_key: str | None = None,
) -> CaseOut:
    idem = submission_key.strip() if submission_key else None
    if idem:
        existing = (
            db.query(DiseaseDiagnosis)
            .filter(
                DiseaseDiagnosis.owner_id == owner.id,
                DiseaseDiagnosis.submission_key == idem,
                DiseaseDiagnosis.is_deleted.is_(False),
            )
            .first()
        )
        if existing is not None:
            plant = get_owned_plant(db, owner, existing.plant_id)
            return to_case_out(existing, plant, duplicate=True)

    plant = get_owned_plant(db, owner, plant_id)
    if plant.is_archived:
        raise AppError(code="plant_not_active", status_code=409)

    # D1: invalid file raises 422 invalid_file before any case is created
    sanitized = sanitize_image_bytes(raw_bytes)
    rel_path = save_private_jpeg(sanitized.jpeg_bytes, "cases")

    rule, code, model_version, label = _evaluate_screening(
        db,
        plant.species_id,
        sanitized.jpeg_bytes,
        sanitized.width,
        sanitized.height,
        sanitized.brightness,
    )

    now = datetime.now(timezone.utc)
    case = DiseaseDiagnosis(
        plant_id=plant.id,
        owner_id=owner.id,
        submission_key=idem,
        image_path=rel_path,
        photo_count=1,
        last_photo_at=now,
        outcome_rule=rule,
        outcome_code=code,
        model_version=model_version,
        predicted_label=label,
        is_shared_with_expert=False,
        review_status="not_requested",
        is_deleted=False,
        created_at=now,
    )
    db.add(case)
    db.commit()
    db.refresh(case)
    return to_case_out(case, plant, duplicate=False)


def replace_case_photo(
    db: Session,
    owner: User,
    case_id: int,
    raw_bytes: bytes,
    submission_key: str | None = None,
) -> CaseOut:
    case, plant = get_owned_case(db, owner, case_id)
    idem = submission_key.strip() if submission_key else None
    if idem and case.submission_key == f"photo:{idem}":
        return to_case_out(case, plant, duplicate=True)

    if plant.is_archived:
        raise AppError(code="plant_not_active", status_code=409)

    sanitized = sanitize_image_bytes(raw_bytes)
    new_path = save_private_jpeg(sanitized.jpeg_bytes, "cases")
    old_path = case.image_path

    rule, code, model_version, label = _evaluate_screening(
        db,
        plant.species_id,
        sanitized.jpeg_bytes,
        sanitized.width,
        sanitized.height,
        sanitized.brightness,
    )

    now = datetime.now(timezone.utc)
    db.add(MediaPurgeQueue(file_path=old_path, purge_at=now + PURGE_DELAY, purged=False))

    case.image_path = new_path
    case.photo_count += 1
    case.last_photo_at = now
    case.outcome_rule = rule
    case.outcome_code = code
    case.model_version = model_version
    case.predicted_label = label
    if idem:
        case.submission_key = f"photo:{idem}"

    if case.review_status == "another_photo_requested":
        case.review_status = "requested"
        db.add(
            ReviewHistoryEvent(
                diagnosis_id=case.id,
                event_type="photo_replaced",
                created_at=now,
            )
        )

    db.commit()
    db.refresh(case)
    return to_case_out(case, plant, duplicate=False)


def delete_case(db: Session, owner: User, case_id: int) -> None:
    """Immediately revoke case & expert access and schedule 24h physical photo purge."""
    case, _ = get_owned_case(db, owner, case_id)
    now = datetime.now(timezone.utc)
    case.is_deleted = True
    case.is_shared_with_expert = False
    if case.image_path:
        db.add(MediaPurgeQueue(file_path=case.image_path, purge_at=now + PURGE_DELAY, purged=False))
    db.commit()


def request_expert_review(
    db: Session, owner: User, case_id: int, data: ReviewRequestCreate
) -> CaseOut:
    """Share an eligible private case with experts after explicit owner consent (FR-10)."""
    if not data.consent:
        raise AppError(code="validation", status_code=422, fields={"consent": "validation.consent"})

    case, plant = get_owned_case(db, owner, case_id)

    if case.review_status in ("requested", "another_photo_requested"):
        return to_case_out(case, plant, duplicate=True)

    if case.outcome_code == "retake" or case.review_status not in ("not_requested", "reviewed"):
        raise AppError(code="not_eligible", status_code=409)

    now = datetime.now(timezone.utc)
    case.is_shared_with_expert = True
    case.review_status = "requested"
    db.add(
        ReviewHistoryEvent(
            diagnosis_id=case.id,
            event_type="requested",
            note=(data.note or "").strip()[:500],
            created_at=now,
        )
    )
    db.commit()
    db.refresh(case)
    return to_case_out(case, plant, duplicate=False)
