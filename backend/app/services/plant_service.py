"""Plant inventory, watering schedule, and care event business logic."""

from datetime import datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AppError
from app.core.security import ensure_utc
from app.integrations.image_sanitizer import (
    delete_private_file,
    resolve_private_file,
    sanitize_image_bytes,
    save_private_jpeg,
)
from app.integrations.plant_provider import plant_metadata_provider
from app.models.plant import CareEvent, Plant, SpeciesMetadata
from app.models.user import User
from app.schemas.plant import (
    CareEventCreateRequest,
    CareEventOut,
    CareLogResponse,
    PlantCreateRequest,
    PlantOut,
    PlantUpdateRequest,
    SpeciesOut,
)

ISTANBUL_TZ = ZoneInfo(settings.timezone)
INTERVAL_MIN = 1
INTERVAL_MAX = 365
REPOT_MONTH_MAX = 36


def _to_ms(dt: datetime | None) -> int | None:
    if dt is None:
        return None
    return int(ensure_utc(dt).timestamp() * 1000)


def calculate_next_watering_date(plant: Plant) -> str:
    """Compute next watering YYYY-MM-DD in Europe/Istanbul."""
    base_dt = ensure_utc(plant.last_watered_at or plant.created_at).astimezone(ISTANBUL_TZ)
    due_date = base_dt.date() + timedelta(days=plant.watering_interval_days)
    return due_date.isoformat()


def to_plant_out(plant: Plant) -> PlantOut:
    """Serialize Plant ORM instance to frontend-compatible PlantOut."""
    return PlantOut(
        id=plant.id,
        name=plant.name,
        speciesId=plant.species_id,
        location=plant.location,
        wateringIntervalDays=plant.watering_interval_days,
        intervalSource=plant.interval_source,
        fertilizeEveryDays=plant.fertilize_every_days,
        repotEveryMonths=plant.repot_every_months,
        note=plant.note,
        hasPhoto=bool(plant.photo_path),
        archived=plant.is_archived,
        createdAt=_to_ms(plant.created_at) or 0,
        updatedAt=_to_ms(plant.updated_at) or 0,
        lastWateredAt=_to_ms(plant.last_watered_at),
        lastFertilizedAt=_to_ms(plant.last_fertilized_at),
        lastRepottedAt=_to_ms(plant.last_repotted_at),
        nextWateringDate=calculate_next_watering_date(plant),
    )


def to_care_event_out(event: CareEvent) -> CareEventOut:
    """Serialize CareEvent ORM instance to CareEventOut."""
    return CareEventOut(
        id=event.id,
        plantId=event.plant_id,
        ownerId=event.owner_id,
        type=event.event_type,
        at=_to_ms(event.occurred_at) or 0,
    )


def to_species_out(species: SpeciesMetadata) -> SpeciesOut:
    return SpeciesOut(
        id=species.species_id,
        tr=species.common_name_tr,
        en=species.common_name_en,
        latin=species.scientific_name,
        water=species.default_watering_days,
        screening=species.is_screening_supported,
    )


def _parse_whole_interval(
    value: Any, *, required: bool, max_val: int, range_key: str
) -> tuple[int | None, str | None]:
    if value is None or (isinstance(value, str) and not value.strip()):
        return (None, "validation.required" if required else None)
    if isinstance(value, bool):
        return None, "validation.wholeDays"
    if isinstance(value, float):
        return None, "validation.wholeDays"
    raw = str(value).strip()
    if not raw.isdigit():
        return None, "validation.wholeDays"
    num = int(raw)
    if num < INTERVAL_MIN or num > max_val:
        return None, range_key
    return num, None


def _validate_plant_fields(db: Session, payload: dict[str, Any]) -> dict[str, Any]:
    errors: dict[str, str] = {}

    name = str(payload.get("name") or "").strip()
    if not name:
        errors["name"] = "validation.required"
    elif len(name) > 40:
        errors["name"] = "validation.max40"

    location = payload.get("location")
    if location not in ("indoor", "outdoor"):
        errors["location"] = "validation.required"

    species_id = str(payload.get("speciesId") or "").strip()
    if species_id != "unknown" and plant_metadata_provider.get_species_details(db, species_id) is None:
        errors["speciesId"] = "validation.required"

    watering_days, w_err = _parse_whole_interval(
        payload.get("wateringIntervalDays"),
        required=True,
        max_val=INTERVAL_MAX,
        range_key="validation.intervalRange",
    )
    if w_err:
        errors["wateringIntervalDays"] = w_err

    interval_source = payload.get("intervalSource")
    if interval_source not in ("manual", "suggested"):
        errors.setdefault("wateringIntervalDays", "validation.required")

    fert_days, f_err = _parse_whole_interval(
        payload.get("fertilizeEveryDays"),
        required=False,
        max_val=INTERVAL_MAX,
        range_key="validation.intervalRange",
    )
    if f_err:
        errors["fertilizeEveryDays"] = f_err

    repot_months, r_err = _parse_whole_interval(
        payload.get("repotEveryMonths"),
        required=False,
        max_val=REPOT_MONTH_MAX,
        range_key="validation.monthRange",
    )
    if r_err:
        errors["repotEveryMonths"] = r_err

    note = str(payload.get("note") or "").strip()
    if len(note) > 500:
        errors["note"] = "validation.max500"

    if errors:
        raise AppError(code="validation", status_code=422, fields=errors)

    return {
        "name": name,
        "location": location,
        "species_id": species_id,
        "watering_interval_days": watering_days,
        "interval_source": interval_source,
        "fertilize_every_days": fert_days,
        "repot_every_months": repot_months,
        "note": note,
    }


def get_owned_plant(db: Session, owner: User, plant_id: int) -> Plant:
    """Fetch a plant owned by `owner`; return 404 for others' plants (NFR-01)."""
    plant = db.query(Plant).filter(Plant.id == plant_id, Plant.owner_id == owner.id).first()
    if plant is None:
        raise AppError(code="not_found", status_code=404)
    return plant


def list_plants(db: Session, owner: User) -> list[PlantOut]:
    plants = (
        db.query(Plant)
        .filter(Plant.owner_id == owner.id)
        .order_by(Plant.created_at.desc(), Plant.id.desc())
        .all()
    )
    return [to_plant_out(p) for p in plants]


def create_plant(db: Session, owner: User, data: PlantCreateRequest) -> PlantOut:
    cleaned = _validate_plant_fields(db, data.model_dump())
    now = datetime.now(timezone.utc)
    plant = Plant(
        owner_id=owner.id,
        created_at=now,
        updated_at=now,
        **cleaned,
    )
    db.add(plant)
    db.commit()
    db.refresh(plant)
    return to_plant_out(plant)


def update_plant(db: Session, owner: User, plant_id: int, data: PlantUpdateRequest) -> PlantOut:
    plant = get_owned_plant(db, owner, plant_id)
    merged = {
        "name": data.name if "name" in data.model_fields_set else plant.name,
        "speciesId": data.speciesId if "speciesId" in data.model_fields_set else plant.species_id,
        "location": data.location if "location" in data.model_fields_set else plant.location,
        "wateringIntervalDays": (
            data.wateringIntervalDays
            if "wateringIntervalDays" in data.model_fields_set
            else plant.watering_interval_days
        ),
        "intervalSource": (
            data.intervalSource if "intervalSource" in data.model_fields_set else plant.interval_source
        ),
        "fertilizeEveryDays": (
            data.fertilizeEveryDays
            if "fertilizeEveryDays" in data.model_fields_set
            else plant.fertilize_every_days
        ),
        "repotEveryMonths": (
            data.repotEveryMonths if "repotEveryMonths" in data.model_fields_set else plant.repot_every_months
        ),
        "note": data.note if "note" in data.model_fields_set else plant.note,
    }
    cleaned = _validate_plant_fields(db, merged)

    # FR-03: A suggested value must never overwrite a manual interval.
    if plant.interval_source == "manual" and cleaned["interval_source"] == "suggested":
        cleaned["watering_interval_days"] = plant.watering_interval_days
        cleaned["interval_source"] = "manual"

    for key, val in cleaned.items():
        setattr(plant, key, val)
    plant.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(plant)
    return to_plant_out(plant)


def set_plant_archived(db: Session, owner: User, plant_id: int, archived: bool) -> PlantOut:
    plant = get_owned_plant(db, owner, plant_id)
    plant.is_archived = archived
    plant.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(plant)
    return to_plant_out(plant)


def upload_plant_photo(db: Session, owner: User, plant_id: int, raw_bytes: bytes) -> PlantOut:
    plant = get_owned_plant(db, owner, plant_id)
    sanitized = sanitize_image_bytes(raw_bytes)
    new_path = save_private_jpeg(sanitized.jpeg_bytes, "plants")
    old_path = plant.photo_path
    plant.photo_path = new_path
    plant.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(plant)
    delete_private_file(old_path)
    return to_plant_out(plant)


def get_plant_photo_bytes(db: Session, owner: User, plant_id: int) -> bytes:
    plant = get_owned_plant(db, owner, plant_id)
    path = resolve_private_file(plant.photo_path)
    if path is None:
        raise AppError(code="not_found", status_code=404)
    return path.read_bytes()


def delete_plant_photo(db: Session, owner: User, plant_id: int) -> None:
    plant = get_owned_plant(db, owner, plant_id)
    old_path = plant.photo_path
    plant.photo_path = None
    plant.updated_at = datetime.now(timezone.utc)
    db.commit()
    delete_private_file(old_path)


def list_care_events(db: Session, owner: User, plant_id: int) -> list[CareEventOut]:
    get_owned_plant(db, owner, plant_id)
    events = (
        db.query(CareEvent)
        .filter(CareEvent.plant_id == plant_id, CareEvent.owner_id == owner.id)
        .order_by(CareEvent.occurred_at.desc(), CareEvent.id.desc())
        .limit(50)
        .all()
    )
    return [to_care_event_out(e) for e in events]


def log_care_event(
    db: Session,
    owner: User,
    plant_id: int,
    data: CareEventCreateRequest,
    idempotency_key: str | None = None,
) -> CareLogResponse:
    if data.type not in ("water", "fertilize", "repot"):
        raise AppError(code="validation", status_code=422, fields={"type": "validation.required"})

    idem = idempotency_key.strip() if idempotency_key else None
    if idem:
        existing = (
            db.query(CareEvent)
            .filter(CareEvent.owner_id == owner.id, CareEvent.idempotency_key == idem)
            .first()
        )
        if existing is not None:
            plant = get_owned_plant(db, owner, existing.plant_id)
            return CareLogResponse(
                event=to_care_event_out(existing),
                plant=to_plant_out(plant),
                duplicate=True,
            )

    plant = get_owned_plant(db, owner, plant_id)
    if plant.is_archived:
        raise AppError(code="plant_archived", status_code=409)

    now = datetime.now(timezone.utc)
    event = CareEvent(
        plant_id=plant.id,
        owner_id=owner.id,
        event_type=data.type,
        idempotency_key=idem,
        occurred_at=now,
        notes=data.notes,
    )
    db.add(event)

    if data.type == "water":
        plant.last_watered_at = now
    elif data.type == "fertilize":
        plant.last_fertilized_at = now
    elif data.type == "repot":
        plant.last_repotted_at = now
    plant.updated_at = now

    db.commit()
    db.refresh(event)
    db.refresh(plant)
    return CareLogResponse(
        event=to_care_event_out(event),
        plant=to_plant_out(plant),
        duplicate=False,
    )


def list_species(db: Session, query: str = "") -> list[SpeciesOut]:
    return [to_species_out(s) for s in plant_metadata_provider.search_species(db, query)]
