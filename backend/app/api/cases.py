"""Leaf photo cases and expert review-request REST endpoints."""

from fastapi import APIRouter, Depends, File, Form, Header, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_owner
from app.models.user import User
from app.schemas.auth import OkResponse
from app.schemas.case import CaseOut, ReviewRequestCreate
from app.services import case_service

router = APIRouter(prefix="/cases", tags=["cases"])


@router.get("", response_model=list[CaseOut])
def list_cases(
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return case_service.list_cases(db, owner)


@router.post("", response_model=CaseOut, status_code=status.HTTP_201_CREATED)
async def create_case(
    plant_id: int = Form(...),
    image: UploadFile = File(...),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    raw = await image.read()
    return case_service.create_case(db, owner, plant_id, raw, idempotency_key)


@router.get("/{case_id}", response_model=CaseOut)
def get_case(
    case_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return case_service.get_case(db, owner, case_id)


@router.get("/{case_id}/photo")
def get_case_photo(
    case_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    data = case_service.get_case_photo_bytes(db, owner, case_id)
    return Response(content=data, media_type="image/jpeg")


@router.post("/{case_id}/photos", response_model=CaseOut)
async def replace_case_photo(
    case_id: int,
    image: UploadFile = File(...),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    raw = await image.read()
    return case_service.replace_case_photo(db, owner, case_id, raw, idempotency_key)


@router.delete("/{case_id}", response_model=OkResponse)
def delete_case(
    case_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    case_service.delete_case(db, owner, case_id)
    return OkResponse(ok=True)


@router.post("/{case_id}/review-request", response_model=CaseOut)
def request_review(
    case_id: int,
    payload: ReviewRequestCreate,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return case_service.request_expert_review(db, owner, case_id, payload)
