"""Pydantic schemas for the agricultural expert review workflow."""

from pydantic import BaseModel

from app.schemas.case import CaseOutcomeOut, ReviewHistoryItemOut


class ExpertQueueItemOut(BaseModel):
    id: int
    speciesId: str
    location: str
    ownerAlias: str
    requestedAt: int
    outcomeCode: str


class ExpertCaseDetailOut(BaseModel):
    id: int
    speciesId: str
    location: str
    ownerAlias: str
    requestedAt: int
    note: str
    outcome: CaseOutcomeOut
    history: list[ReviewHistoryItemOut] = []


class ExpertRespondRequest(BaseModel):
    kind: str = "response"  # "response" | "another_photo"
    text: str = ""
