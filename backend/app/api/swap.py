"""Seedling/seed swap, messaging, moderation report, and user block REST endpoints."""

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_owner
from app.models.user import User
from app.schemas.auth import OkResponse
from app.schemas.swap import (
    BlockCreateRequest,
    BlockedUserOut,
    MySwapListingOut,
    MySwapRequestOut,
    ReportCreateRequest,
    SwapListingCreateRequest,
    SwapListingDetailOut,
    SwapListingOut,
    SwapMessageCreate,
    SwapMessageOut,
    SwapRequestCreate,
    SwapRequestOut,
)
from app.services import swap_service

router = APIRouter(tags=["swap"])


@router.get("/swap/listings", response_model=list[SwapListingOut])
def list_listings(
    city: str = Query(default=""),
    q: str = Query(default=""),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.list_open_listings(db, owner, city_id=city, query=q)


@router.get("/swap/listings/mine", response_model=list[MySwapListingOut])
def my_listings(
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.list_my_listings(db, owner)


@router.post("/swap/listings", response_model=SwapListingOut, status_code=status.HTTP_201_CREATED)
def create_listing(
    payload: SwapListingCreateRequest,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.create_listing(db, owner, payload)


@router.get("/swap/listings/{listing_id}", response_model=SwapListingDetailOut)
def get_listing(
    listing_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.get_listing_detail(db, owner, listing_id)


@router.post("/swap/listings/{listing_id}/photo", response_model=SwapListingOut)
async def upload_listing_photo(
    listing_id: int,
    image: UploadFile = File(...),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    raw = await image.read()
    return swap_service.upload_listing_photo(db, owner, listing_id, raw)


@router.get("/swap/listings/{listing_id}/photo")
def get_listing_photo(
    listing_id: int,
    _owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    data = swap_service.get_listing_photo_bytes(db, listing_id)
    return Response(content=data, media_type="image/jpeg")


@router.post("/swap/listings/{listing_id}/close", response_model=OkResponse)
def close_listing(
    listing_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    swap_service.close_listing(db, owner, listing_id)
    return OkResponse(ok=True)


@router.post("/swap/listings/{listing_id}/requests", response_model=SwapRequestOut)
def request_swap(
    listing_id: int,
    payload: SwapRequestCreate,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.create_swap_request(db, owner, listing_id, payload.message)


@router.get("/swap/requests/mine", response_model=list[MySwapRequestOut])
def my_requests(
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.list_my_requests(db, owner)


@router.post("/swap/requests/{request_id}/accept", response_model=SwapRequestOut)
def accept_request(
    request_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.accept_swap_request(db, owner, request_id)


@router.post("/swap/requests/{request_id}/withdraw", response_model=SwapRequestOut)
def withdraw_request(
    request_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.withdraw_swap_request(db, owner, request_id)


@router.get("/swap/requests/{request_id}/messages", response_model=list[SwapMessageOut])
def list_messages(
    request_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.list_messages(db, owner, request_id)


@router.post("/swap/requests/{request_id}/messages", response_model=SwapMessageOut)
def send_message(
    request_id: int,
    payload: SwapMessageCreate,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.send_message(db, owner, request_id, payload.text)


@router.post("/reports", response_model=OkResponse)
def report_content(
    payload: ReportCreateRequest,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    swap_service.create_report(db, owner, payload)
    return OkResponse(ok=True)


@router.get("/blocks", response_model=list[BlockedUserOut])
def list_blocks(
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return swap_service.list_blocked_users(db, owner)


@router.post("/blocks", response_model=OkResponse)
def block_user(
    payload: BlockCreateRequest,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    swap_service.block_user(db, owner, payload.target)
    return OkResponse(ok=True)


@router.delete("/blocks/{user_id}", response_model=OkResponse)
def unblock_user(
    user_id: int,
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    swap_service.unblock_user(db, owner, user_id)
    return OkResponse(ok=True)
