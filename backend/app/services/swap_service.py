"""Non-commercial seedling/seed swap, messaging, moderation report, and block service (FR-12)."""

from datetime import datetime, timezone
import re

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.constants import CITIES
from app.core.exceptions import AppError
from app.core.security import ensure_utc
from app.integrations.image_sanitizer import resolve_private_file, sanitize_image_bytes, save_private_jpeg
from app.models.swap import Report, SeedlingSwapListing, SwapMessage, SwapRequest, UserBlock
from app.models.user import User
from app.schemas.swap import (
    BlockedUserOut,
    MySwapListingOut,
    MySwapRequestOut,
    ReportCreateRequest,
    SwapListingCreateRequest,
    SwapListingDetailOut,
    SwapListingOut,
    SwapMessageOut,
    SwapRequestOut,
)

_MOBILE_RE = re.compile(r"(\+?90)?\s*\(?0?5\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}")
_DIGITS_10_RE = re.compile(r"\d{10,}")
_IBAN_RE = re.compile(r"\bTR\d{2}[\s\d]{16,}", re.IGNORECASE)
_PRICE_RE = re.compile(r"(₺|\$|€|\btl\b|\blira\b|\bfiyat|\bücret|\bprice\b|\bpaid\b|\bsatılık|\bfor sale\b)", re.IGNORECASE)
_ADDRESS_RE = re.compile(
    r"(\bmah(alle(si)?)?\.?\s|\bsokak|\bsk\.|\bcadde|\bcd\.|\bapt\b|\bapartman|\bdaire\b|\bno\s*:\s*\d|\bstreet\b|\bavenue\b)",
    re.IGNORECASE,
)


def _to_ms(dt: datetime) -> int:
    return int(ensure_utc(dt).timestamp() * 1000)


def swap_text_problem(text: str) -> str | None:
    """Reject phone numbers, prices/IBAN, and street addresses in swap texts (FR-12)."""
    digits_only = re.sub(r"[\s().-]", "", text)
    if _DIGITS_10_RE.search(digits_only) or _MOBILE_RE.search(text):
        return "swap.err.phone"
    if _IBAN_RE.search(text) or _PRICE_RE.search(text):
        return "swap.err.price"
    if _ADDRESS_RE.search(text):
        return "swap.err.address"
    return None


def _is_blocked_pair(db: Session, user_a: int, user_b: int) -> bool:
    return (
        db.query(UserBlock)
        .filter(
            or_(
                (UserBlock.blocker_id == user_a) & (UserBlock.blocked_user_id == user_b),
                (UserBlock.blocker_id == user_b) & (UserBlock.blocked_user_id == user_a),
            )
        )
        .first()
        is not None
    )


def _blocked_user_ids(db: Session, user_id: int) -> set[int]:
    rows = (
        db.query(UserBlock)
        .filter(or_(UserBlock.blocker_id == user_id, UserBlock.blocked_user_id == user_id))
        .all()
    )
    ids: set[int] = set()
    for r in rows:
        ids.add(r.blocked_user_id if r.blocker_id == user_id else r.blocker_id)
    return ids


def _user_name(db: Session, user_id: int) -> str:
    u = db.get(User, user_id)
    return u.display_name if u else "—"


def _to_listing_out(db: Session, listing: SeedlingSwapListing) -> SwapListingOut:
    return SwapListingOut(
        id=listing.id,
        ownerId=listing.owner_id,
        ownerName=_user_name(db, listing.owner_id),
        title=listing.title,
        kind=listing.kind,
        speciesText=listing.species_text,
        quantity=listing.quantity,
        description=listing.description,
        cityId=listing.city_id,
        hasPhoto=bool(listing.photo_path),
        status=listing.status,
        acceptedRequestId=listing.accepted_request_id,
        createdAt=_to_ms(listing.created_at),
    )


def _to_request_out(db: Session, req: SwapRequest, *, include_name: bool = False) -> SwapRequestOut:
    return SwapRequestOut(
        id=req.id,
        listingId=req.listing_id,
        requesterId=req.requester_id,
        requesterName=_user_name(db, req.requester_id) if include_name else None,
        status=req.status,
        createdAt=_to_ms(req.created_at),
    )


def list_open_listings(
    db: Session, owner: User, *, city_id: str = "", query: str = ""
) -> list[SwapListingOut]:
    blocked = _blocked_user_ids(db, owner.id)
    rows = (
        db.query(SeedlingSwapListing)
        .filter(
            SeedlingSwapListing.status == "open",
            SeedlingSwapListing.owner_id != owner.id,
        )
        .order_by(SeedlingSwapListing.created_at.desc(), SeedlingSwapListing.id.desc())
        .all()
    )
    q = query.strip().lower()
    out: list[SwapListingOut] = []
    for l in rows:
        if l.owner_id in blocked:
            continue
        if city_id and l.city_id != city_id:
            continue
        if q and q not in f"{l.title} {l.species_text}".lower():
            continue
        out.append(_to_listing_out(db, l))
    return out


def list_my_listings(db: Session, owner: User) -> list[MySwapListingOut]:
    rows = (
        db.query(SeedlingSwapListing)
        .filter(SeedlingSwapListing.owner_id == owner.id)
        .order_by(SeedlingSwapListing.created_at.desc(), SeedlingSwapListing.id.desc())
        .all()
    )
    out: list[MySwapListingOut] = []
    for l in rows:
        pending_count = (
            db.query(SwapRequest)
            .filter(SwapRequest.listing_id == l.id, SwapRequest.status == "pending")
            .count()
        )
        base = _to_listing_out(db, l)
        out.append(MySwapListingOut(**base.model_dump(), pendingCount=pending_count))
    return out


def get_listing_detail(db: Session, owner: User, listing_id: int) -> SwapListingDetailOut:
    listing = db.get(SeedlingSwapListing, listing_id)
    if listing is None:
        raise AppError(code="not_found", status_code=404)

    is_owner = listing.owner_id == owner.id
    has_request = (
        db.query(SwapRequest)
        .filter(SwapRequest.listing_id == listing_id, SwapRequest.requester_id == owner.id)
        .first()
        is not None
    )
    if not is_owner and (_is_blocked_pair(db, owner.id, listing.owner_id) or listing.status != "open") and not has_request:
        raise AppError(code="not_found", status_code=404)

    if is_owner:
        reqs = db.query(SwapRequest).filter(SwapRequest.listing_id == listing_id).all()
    else:
        reqs = (
            db.query(SwapRequest)
            .filter(SwapRequest.listing_id == listing_id, SwapRequest.requester_id == owner.id)
            .all()
        )
    base = _to_listing_out(db, listing)
    return SwapListingDetailOut(
        **base.model_dump(),
        isOwner=is_owner,
        requests=[_to_request_out(db, r, include_name=True) for r in reqs],
    )


def create_listing(db: Session, owner: User, data: SwapListingCreateRequest) -> SwapListingOut:
    fields: dict[str, str] = {}
    title = data.title.strip()
    species_text = data.speciesText.strip()
    description = data.description.strip()

    if len(title) < 3 or len(title) > 60:
        fields["title"] = "validation.titleLength"
    if not species_text:
        fields["speciesText"] = "validation.required"
    if data.cityId not in CITIES:
        fields["cityId"] = "validation.required"

    qty_raw = str(data.quantity).strip()
    if isinstance(data.quantity, (bool, float)) or not qty_raw.isdigit() or not (1 <= int(qty_raw) <= 999):
        fields["quantity"] = "validation.quantity"

    if len(description) > 500:
        fields["description"] = "validation.max500"

    for fname, val in (("title", title), ("description", description), ("speciesText", species_text)):
        prob = swap_text_problem(val)
        if prob and fname not in fields:
            fields[fname] = prob

    if fields:
        raise AppError(code="validation", status_code=422, fields=fields)

    kind = data.kind if data.kind in ("seedling", "seed", "cutting") else "seedling"
    listing = SeedlingSwapListing(
        owner_id=owner.id,
        title=title,
        kind=kind,
        species_text=species_text,
        quantity=int(qty_raw),
        description=description,
        city_id=data.cityId,
        status="open",
        created_at=datetime.now(timezone.utc),
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return _to_listing_out(db, listing)


def upload_listing_photo(db: Session, owner: User, listing_id: int, raw_bytes: bytes) -> SwapListingOut:
    listing = (
        db.query(SeedlingSwapListing)
        .filter(SeedlingSwapListing.id == listing_id, SeedlingSwapListing.owner_id == owner.id)
        .first()
    )
    if listing is None:
        raise AppError(code="not_found", status_code=404)

    sanitized = sanitize_image_bytes(raw_bytes)
    listing.photo_path = save_private_jpeg(sanitized.jpeg_bytes, "swap")
    db.commit()
    db.refresh(listing)
    return _to_listing_out(db, listing)


def get_listing_photo_bytes(db: Session, listing_id: int) -> bytes:
    listing = db.get(SeedlingSwapListing, listing_id)
    if listing is None:
        raise AppError(code="not_found", status_code=404)
    path = resolve_private_file(listing.photo_path)
    if path is None:
        raise AppError(code="not_found", status_code=404)
    return path.read_bytes()


def close_listing(db: Session, owner: User, listing_id: int) -> None:
    listing = (
        db.query(SeedlingSwapListing)
        .filter(SeedlingSwapListing.id == listing_id, SeedlingSwapListing.owner_id == owner.id)
        .first()
    )
    if listing is None:
        raise AppError(code="not_found", status_code=404)

    listing.status = "closed"
    pending_reqs = (
        db.query(SwapRequest)
        .filter(SwapRequest.listing_id == listing_id, SwapRequest.status == "pending")
        .all()
    )
    for req in pending_reqs:
        req.status = "declined"
    db.commit()


def create_swap_request(
    db: Session, owner: User, listing_id: int, message: str | None = None
) -> SwapRequestOut:
    listing = db.get(SeedlingSwapListing, listing_id)
    if listing is None or listing.status != "open":
        raise AppError(code="listing_closed", status_code=409)
    if listing.owner_id == owner.id:
        raise AppError(code="forbidden", status_code=403)
    if _is_blocked_pair(db, owner.id, listing.owner_id):
        raise AppError(code="blocked", status_code=403)

    existing = (
        db.query(SwapRequest)
        .filter(
            SwapRequest.listing_id == listing_id,
            SwapRequest.requester_id == owner.id,
            SwapRequest.status.in_(("pending", "accepted")),
        )
        .first()
    )
    if existing is not None:
        return _to_request_out(db, existing)

    text = (message or "").strip()
    if text:
        prob = swap_text_problem(text)
        if prob:
            raise AppError(code="validation", status_code=422, fields={"message": prob})

    now = datetime.now(timezone.utc)
    req = SwapRequest(
        listing_id=listing_id,
        requester_id=owner.id,
        status="pending",
        created_at=now,
    )
    db.add(req)
    db.flush()
    if text:
        db.add(SwapMessage(request_id=req.id, sender_id=owner.id, text=text[:500], created_at=now))
    db.commit()
    db.refresh(req)
    return _to_request_out(db, req)


def accept_swap_request(db: Session, owner: User, request_id: int) -> SwapRequestOut:
    req = db.get(SwapRequest, request_id)
    listing = db.get(SeedlingSwapListing, req.listing_id) if req else None
    if req is None or listing is None or listing.owner_id != owner.id:
        raise AppError(code="not_found", status_code=404)
    if listing.status != "open" or req.status != "pending":
        raise AppError(code="listing_closed", status_code=409)

    req.status = "accepted"
    listing.status = "closed"
    listing.accepted_request_id = req.id

    others = (
        db.query(SwapRequest)
        .filter(
            SwapRequest.listing_id == listing.id,
            SwapRequest.id != req.id,
            SwapRequest.status == "pending",
        )
        .all()
    )
    for other in others:
        other.status = "declined"

    db.commit()
    db.refresh(req)
    return _to_request_out(db, req)


def withdraw_swap_request(db: Session, owner: User, request_id: int) -> SwapRequestOut:
    req = (
        db.query(SwapRequest)
        .filter(SwapRequest.id == request_id, SwapRequest.requester_id == owner.id)
        .first()
    )
    if req is None or req.status != "pending":
        raise AppError(code="not_found", status_code=404)
    req.status = "withdrawn"
    db.commit()
    db.refresh(req)
    return _to_request_out(db, req)


def list_my_requests(db: Session, owner: User) -> list[MySwapRequestOut]:
    rows = (
        db.query(SwapRequest)
        .filter(SwapRequest.requester_id == owner.id)
        .order_by(SwapRequest.created_at.desc(), SwapRequest.id.desc())
        .all()
    )
    out: list[MySwapRequestOut] = []
    for r in rows:
        listing = db.get(SeedlingSwapListing, r.listing_id)
        base = _to_request_out(db, r)
        out.append(
            MySwapRequestOut(
                **base.model_dump(),
                listingTitle=listing.title if listing else "—",
                cityId=listing.city_id if listing else None,
                ownerName=_user_name(db, listing.owner_id) if listing else "—",
            )
        )
    return out


def _get_participant_request(db: Session, owner: User, request_id: int) -> tuple[SwapRequest, SeedlingSwapListing]:
    req = db.get(SwapRequest, request_id)
    listing = db.get(SeedlingSwapListing, req.listing_id) if req else None
    if req is None or listing is None or (req.requester_id != owner.id and listing.owner_id != owner.id):
        raise AppError(code="not_found", status_code=404)
    return req, listing


def list_messages(db: Session, owner: User, request_id: int) -> list[SwapMessageOut]:
    _get_participant_request(db, owner, request_id)
    rows = (
        db.query(SwapMessage)
        .filter(SwapMessage.request_id == request_id)
        .order_by(SwapMessage.created_at.asc(), SwapMessage.id.asc())
        .all()
    )
    return [
        SwapMessageOut(
            id=m.id,
            requestId=m.request_id,
            senderId=m.sender_id,
            senderName=_user_name(db, m.sender_id),
            mine=(m.sender_id == owner.id),
            text=m.text,
            at=_to_ms(m.created_at),
        )
        for m in rows
    ]


def send_message(db: Session, owner: User, request_id: int, raw_text: str) -> SwapMessageOut:
    req, listing = _get_participant_request(db, owner, request_id)
    if req.status not in ("pending", "accepted"):
        raise AppError(code="conversation_closed", status_code=409)

    other_id = listing.owner_id if req.requester_id == owner.id else req.requester_id
    if _is_blocked_pair(db, owner.id, other_id):
        raise AppError(code="blocked", status_code=403)

    text = raw_text.strip()
    if not text or len(text) > 500:
        raise AppError(code="validation", status_code=422, fields={"text": "validation.message"})

    prob = swap_text_problem(text)
    if prob:
        raise AppError(code="validation", status_code=422, fields={"text": prob})

    msg = SwapMessage(
        request_id=request_id,
        sender_id=owner.id,
        text=text,
        created_at=datetime.now(timezone.utc),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return SwapMessageOut(
        id=msg.id,
        requestId=msg.request_id,
        senderId=msg.sender_id,
        senderName=owner.display_name,
        mine=True,
        text=msg.text,
        at=_to_ms(msg.created_at),
    )


def create_report(db: Session, owner: User, data: ReportCreateRequest) -> None:
    db.add(
        Report(
            reporter_id=owner.id,
            target_type=data.targetType.strip()[:32],
            target_id=str(data.targetId)[:64],
            reason=data.reason.strip()[:500],
            created_at=datetime.now(timezone.utc),
        )
    )
    db.commit()


def block_user(db: Session, owner: User, target: object) -> None:
    try:
        target_user_id = int(target)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        raise AppError(code="validation", status_code=422)

    if target_user_id == owner.id or db.get(User, target_user_id) is None:
        raise AppError(code="validation", status_code=422)

    existing = (
        db.query(UserBlock)
        .filter(UserBlock.blocker_id == owner.id, UserBlock.blocked_user_id == target_user_id)
        .first()
    )
    if existing is None:
        db.add(
            UserBlock(
                blocker_id=owner.id,
                blocked_user_id=target_user_id,
                created_at=datetime.now(timezone.utc),
            )
        )
        db.commit()


def unblock_user(db: Session, owner: User, target_user_id: int) -> None:
    row = (
        db.query(UserBlock)
        .filter(UserBlock.blocker_id == owner.id, UserBlock.blocked_user_id == target_user_id)
        .first()
    )
    if row is not None:
        db.delete(row)
        db.commit()


def list_blocked_users(db: Session, owner: User) -> list[BlockedUserOut]:
    rows = db.query(UserBlock).filter(UserBlock.blocker_id == owner.id).all()
    return [
        BlockedUserOut(
            userId=r.blocked_user_id,
            name=_user_name(db, r.blocked_user_id),
            at=_to_ms(r.created_at),
        )
        for r in rows
    ]
