"""Weather advisories REST endpoint."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_owner
from app.models.user import User
from app.schemas.weather import WeatherAdvisoriesOut
from app.services import weather_service

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("/advisories", response_model=WeatherAdvisoriesOut)
def get_advisories(
    refresh: int = Query(default=0),
    owner: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return weather_service.get_weather_advisories(db, owner, refresh=bool(refresh))
