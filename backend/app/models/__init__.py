"""ORM model registry for SQLAlchemy metadata discovery."""

from app.core.database import Base
from app.models.case import DiseaseDiagnosis, ExpertReview, MediaPurgeQueue, ReviewHistoryEvent
from app.models.plant import CareEvent, Plant, SpeciesMetadata
from app.models.swap import Report, SeedlingSwapListing, SwapMessage, SwapRequest, UserBlock
from app.models.user import PasswordResetToken, User, UserSession
from app.models.weather import WeatherAlert, WeatherForecastCache

__all__ = [
    "Base",
    "User",
    "UserSession",
    "PasswordResetToken",
    "SpeciesMetadata",
    "Plant",
    "CareEvent",
    "DiseaseDiagnosis",
    "ExpertReview",
    "ReviewHistoryEvent",
    "MediaPurgeQueue",
    "WeatherForecastCache",
    "WeatherAlert",
    "SeedlingSwapListing",
    "SwapRequest",
    "SwapMessage",
    "Report",
    "UserBlock",
]
