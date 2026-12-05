"""Agricultural expert review queue and response business logic (FR-10, FR-11)."""

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.core.security import ensure_utc
from app.integrations.image_sanitizer import resolve_private_file
from app.models.case import DiseaseDiagnosis, ExpertReview, ReviewHistoryEvent
from app.models.user import User
from app.schemas.case import CaseOutcomeOut, ReviewHistoryItemOut
from app.schemas.expert import ExpertCaseDetailOut, ExpertQueueItemOut, ExpertRespondRequest


def _to_ms(dt: datetime) -> int:
    return int(ensure_utc(dt).timestamp() * 1000)


def _owner_alias(owner_id: int) -> str:
    return f"#{owner_id:04d}"


def _latest_request_event(case: DiseaseDiagnosis) -> ReviewHistoryEvent | None:
    req_events = [e for e in case.history_events if e.event_type == "requested"]
    if not req_events:
        return None
    return max(req_events, key=lambda e: (e.created_at, e.id))


def _get_shared_active_case(db: Session, case_id: int) -> DiseaseDiagnosis:
    case = db.get(DiseaseDiagnosis, case_id)
    if case is None:
        raise AppError(code="not_found", status_code=404)
    if case.is_deleted or not case.is_shared_with_expert or case.review_status != "requested":
        raise AppError(code="not_shared", status_code=403)
    return case


def list_expert_queue(db: Session) -> list[ExpertQueueItemOut]:
    """List anonymized cases with an active pending expert review request."""
    rows = (
        db.query(DiseaseDiagnosis)
        .filter(
            DiseaseDiagnosis.is_deleted.is_(False),
            DiseaseDiagnosis.is_shared_with_expert.is_(True),
            DiseaseDiagnosis.review_status == "requested",
        )
        .all()
    )
    items: list[ExpertQueueItemOut] = []
    for c in rows:
        req = _latest_request_event(c)
        req_at = _to_ms(req.created_at) if req else _to_ms(c.created_at)
        items.append(
            ExpertQueueItemOut(
                id=c.id,
                speciesId=c.plant.species_id,
                location=c.plant.location,
                ownerAlias=_owner_alias(c.owner_id),
                requestedAt=req_at,
                outcomeCode=c.outcome_code,
            )
        )
    items.sort(key=lambda x: x.requestedAt)
    return items


def get_expert_case(db: Session, case_id: int) -> ExpertCaseDetailOut:
    """Fetch full anonymized case context for a shared pending review."""
    case = _get_shared_active_case(db, case_id)
    req = _latest_request_event(case)
    req_at = _to_ms(req.created_at) if req else _to_ms(case.created_at)
    history = [
        ReviewHistoryItemOut(
            type=ev.event_type,
            at=_to_ms(ev.created_at),
            by=ev.actor_name,
            note=ev.note,
            text=ev.text,
        )
        for ev in sorted(case.history_events, key=lambda e: (e.created_at, e.id))
        if ev.event_type != "requested" or ev == req
    ]
    return ExpertCaseDetailOut(
        id=case.id,
        speciesId=case.plant.species_id,
        location=case.plant.location,
        ownerAlias=_owner_alias(case.owner_id),
        requestedAt=req_at,
        note=(req.note or "") if req else "",
        outcome=CaseOutcomeOut(
            rule=case.outcome_rule,
            code=case.outcome_code,
            at=_to_ms(case.last_photo_at),
            modelVersion=case.model_version,
            label=case.predicted_label,
        ),
        history=history,
    )


def get_expert_case_photo_bytes(db: Session, case_id: int) -> bytes:
    """Stream EXIF-stripped photo bytes only for shared pending cases."""
    case = _get_shared_active_case(db, case_id)
    path = resolve_private_file(case.image_path)
    if path is None:
        raise AppError(code="not_found", status_code=404)
    return path.read_bytes()


def submit_expert_response(
    db: Session, expert: User, case_id: int, data: ExpertRespondRequest
) -> None:
    """Record a single expert observation or clearer-photo request."""
    case = db.get(DiseaseDiagnosis, case_id)
    if case is None:
        raise AppError(code="not_found", status_code=404)
    if case.is_deleted or not case.is_shared_with_expert:
        raise AppError(code="not_shared", status_code=403)
    if case.review_status != "requested":
        raise AppError(code="review_closed", status_code=409)

    if data.kind not in ("response", "another_photo"):
        raise AppError(code="validation", status_code=422, fields={"kind": "validation.required"})

    text = data.text.strip()
    if len(text) < 10 or len(text) > 2000:
        raise AppError(code="validation", status_code=422, fields={"text": "validation.textLength"})

    now = datetime.now(timezone.utc)
    db.add(
        ExpertReview(
            diagnosis_id=case.id,
            expert_id=expert.id,
            decision=data.kind,
            observation_text=text,
            reviewed_at=now,
        )
    )
    case.review_status = "another_photo_requested" if data.kind == "another_photo" else "reviewed"
    db.add(
        ReviewHistoryEvent(
            diagnosis_id=case.id,
            event_type=data.kind,
            actor_name=expert.display_name,
            text=text,
            created_at=now,
        )
    )
    db.commit()
