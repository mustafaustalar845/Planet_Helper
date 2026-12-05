"""Pydantic schemas for non-commercial seedling/seed swap, messaging, reports, and blocks."""

from typing import Any

from pydantic import BaseModel


class SwapListingCreateRequest(BaseModel):
    title: str = ""
    kind: str = "seedling"
    speciesText: str = ""
    quantity: Any = 1
    cityId: str = ""
    description: str = ""


class SwapRequestCreate(BaseModel):
    message: str | None = None


class SwapMessageCreate(BaseModel):
    text: str = ""


class ReportCreateRequest(BaseModel):
    targetType: str = ""
    targetId: Any = ""
    reason: str = ""


class BlockCreateRequest(BaseModel):
    target: Any = None


class SwapRequestOut(BaseModel):
    id: int
    listingId: int
    requesterId: int
    requesterName: str | None = None
    status: str
    createdAt: int


class MySwapRequestOut(SwapRequestOut):
    listingTitle: str
    cityId: str | None = None
    ownerName: str


class SwapListingOut(BaseModel):
    id: int
    ownerId: int
    ownerName: str
    title: str
    kind: str
    speciesText: str
    quantity: int
    description: str
    cityId: str
    hasPhoto: bool
    status: str
    acceptedRequestId: int | None = None
    createdAt: int


class MySwapListingOut(SwapListingOut):
    pendingCount: int = 0


class SwapListingDetailOut(SwapListingOut):
    isOwner: bool
    requests: list[SwapRequestOut] = []


class SwapMessageOut(BaseModel):
    id: int
    requestId: int
    senderId: int
    senderName: str
    mine: bool
    text: str
    at: int


class BlockedUserOut(BaseModel):
    userId: int
    name: str
    at: int
