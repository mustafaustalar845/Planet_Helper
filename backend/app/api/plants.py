"""Plant inventory, care events, and species metadata REST endpoints."""

from fastapi import APIRouter, Depends, File, Header, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_owner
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
from app.services import plant_service

router = APIRouter(tags=["plants"])


@router.get("/species", response_model=list[SpeciesOut])
def search_species(
    q: str = Query(default=""),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return plant_service.list_species(db, q)


@router.get("/plants", response_model=list[PlantOut])
def list_plants(
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.list_plants(db, owner)


@router.post("/plants", response_model=PlantOut, status_code=status.HTTP_201_CREATED)
def create_plant(
    payload: PlantCreateRequest,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.create_plant(db, owner, payload)


@router.get("/plants/{plant_id}", response_model=PlantOut)
def get_plant(
    plant_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.to_plant_out(plant_service.get_owned_plant(db, owner, plant_id))


@router.patch("/plants/{plant_id}", response_model=PlantOut)
def update_plant(
    plant_id: int,
    payload: PlantUpdateRequest,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.update_plant(db, owner, plant_id, payload)


@router.post("/plants/{plant_id}/archive", response_model=PlantOut)
def archive_plant(
    plant_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.set_plant_archived(db, owner, plant_id, True)


@router.post("/plants/{plant_id}/restore", response_model=PlantOut)
def restore_plant(
    plant_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.set_plant_archived(db, owner, plant_id, False)


@router.post("/plants/{plant_id}/photo", response_model=PlantOut)
@router.put("/plants/{plant_id}/photo", response_model=PlantOut)
async def upload_plant_photo(
    plant_id: int,
    image: UploadFile = File(...),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    raw = await image.read()
    return plant_service.upload_plant_photo(db, owner, plant_id, raw)


@router.get("/plants/{plant_id}/photo")
def get_plant_photo(
    plant_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    data = plant_service.get_plant_photo_bytes(db, owner, plant_id)
    return Response(content=data, media_type="image/jpeg")


@router.delete("/plants/{plant_id}/photo", status_code=status.HTTP_204_NO_CONTENT)
def delete_plant_photo(
    plant_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    plant_service.delete_plant_photo(db, owner, plant_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/plants/{plant_id}/care-events", response_model=list[CareEventOut])
def list_care_events(
    plant_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.list_care_events(db, owner, plant_id)


@router.post("/plants/{plant_id}/care-events", response_model=CareLogResponse)
def log_care_event(
    plant_id: int,
    payload: CareEventCreateRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return plant_service.log_care_event(db, owner, plant_id, payload, idempotency_key)
