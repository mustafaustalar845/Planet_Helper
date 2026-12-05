"""Pydantic schemas for plants, species metadata, and care events."""

from typing import Any

from pydantic import BaseModel


class PlantCreateRequest(BaseModel):
    name: str = ""
    speciesId: str = "unknown"
    location: str = ""
    wateringIntervalDays: Any = None
    intervalSource: str = "manual"
    fertilizeEveryDays: Any = None
    repotEveryMonths: Any = None
    note: str = ""


class PlantUpdateRequest(BaseModel):
    name: str | None = None
    speciesId: str | None = None
    location: str | None = None
    wateringIntervalDays: Any = None
    intervalSource: str | None = None
    fertilizeEveryDays: Any = None
    repotEveryMonths: Any = None
    note: str | None = None


class CareEventCreateRequest(BaseModel):
    type: str = ""
    notes: str | None = None


class PlantOut(BaseModel):
    id: int
    name: str
    speciesId: str
    location: str
    wateringIntervalDays: int
    intervalSource: str
    fertilizeEveryDays: int | None
    repotEveryMonths: int | None
    note: str
    hasPhoto: bool
    archived: bool
    createdAt: int
    updatedAt: int
    lastWateredAt: int | None
    lastFertilizedAt: int | None
    lastRepottedAt: int | None
    nextWateringDate: str


class CareEventOut(BaseModel):
    id: int
    plantId: int
    ownerId: int
    type: str
    at: int


class CareLogResponse(BaseModel):
    event: CareEventOut
    plant: PlantOut
    duplicate: bool = False


class SpeciesOut(BaseModel):
    id: str
    tr: str
    en: str
    latin: str | None
    water: int
    screening: bool
