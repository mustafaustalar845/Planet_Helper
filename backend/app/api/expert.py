"""Agricultural expert review REST endpoints."""

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_expert
from app.models.user import User
from app.schemas.auth import OkResponse
from app.schemas.expert import ExpertCaseDetailOut, ExpertQueueItemOut, ExpertRespondRequest
from app.services import expert_service

router = APIRouter(prefix="/expert", tags=["expert"])


@router.get("/queue", response_model=list[ExpertQueueItemOut])
def get_queue(
    _expert: User = Depends(require_expert),
    db: Session = Depends(get_db),
):
    return expert_service.list_expert_queue(db)


@router.get("/cases/{case_id}", response_model=ExpertCaseDetailOut)
def get_case(
    case_id: int,
    _expert: User = Depends(require_expert),
    db: Session = Depends(get_db),
):
    return expert_service.get_expert_case(db, case_id)


@router.get("/cases/{case_id}/photo")
def get_case_photo(
    case_id: int,
    _expert: User = Depends(require_expert),
    db: Session = Depends(get_db),
):
    data = expert_service.get_expert_case_photo_bytes(db, case_id)
    return Response(content=data, media_type="image/jpeg")


@router.post("/cases/{case_id}/response", response_model=OkResponse)
def respond_to_case(
    case_id: int,
    payload: ExpertRespondRequest,
    expert: User = Depends(require_expert),
    db: Session = Depends(get_db),
):
    expert_service.submit_expert_response(db, expert, case_id, payload)
    return OkResponse(ok=True)
