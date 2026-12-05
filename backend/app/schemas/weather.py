"""Pydantic schemas for weather advisories."""

from pydantic import BaseModel


class AdvisoryItemOut(BaseModel):
    type: str  # "frost" | "heat"
    at: int
    tempC: float


class ForecastSampleOut(BaseModel):
    at: int
    tempC: float


class WeatherAdvisoriesOut(BaseModel):
    state: str  # "ok" | "no_city" | "no_outdoor" | "unavailable"
    reason: str | None = None  # "missing" | "stale" | "gap"
    providerProblem: str | None = None  # "timeout" | "provider_error"
    cityId: str | None = None
    cityName: str | None = None
    source: str = "OpenWeather"
    demoData: bool = False
    fetchedAt: int | None = None
    ageMinutes: int | None = None
    fromCache: bool = False
    advisories: list[AdvisoryItemOut] = []
    affectedPlants: list[str] = []
    samples: list[ForecastSampleOut] = []
