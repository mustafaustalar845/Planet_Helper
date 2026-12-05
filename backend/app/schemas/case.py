"""Pydantic schemas for leaf photo cases, screening outcomes, and review requests."""

from pydantic import BaseModel


class ReviewRequestCreate(BaseModel):
    consent: bool = False
    note: str | None = None


class CaseOutcomeOut(BaseModel):
    rule: str
    code: str
    at: int
    modelVersion: str | None = None
    label: str | None = None


class ReviewHistoryItemOut(BaseModel):
    type: str
    at: int
    by: str | None = None
    note: str | None = None
    text: str | None = None


class CaseReviewOut(BaseModel):
    status: str
    history: list[ReviewHistoryItemOut] = []


class CaseOut(BaseModel):
    id: int
    plantId: int
    plantName: str
    plantArchived: bool
    speciesId: str
    location: str
    createdAt: int
    photoCount: int
    lastPhotoAt: int
    outcome: CaseOutcomeOut
    review: CaseReviewOut
    duplicate: bool = False
