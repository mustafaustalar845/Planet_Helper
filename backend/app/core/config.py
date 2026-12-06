"""Application settings loaded from environment variables."""

from dataclasses import dataclass, field
import logging
import os
from pathlib import Path
import secrets

BASE_DIR = Path(__file__).resolve().parents[2]
logger = logging.getLogger(__name__)


def _parse_origins(raw: str | None) -> list[str]:
    if not raw:
        return ["http://localhost:5173", "http://127.0.0.1:5173"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def _resolve_jwt_secret() -> str:
    env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if env_secret:
        return env_secret
    logger.warning(
        "JWT_SECRET_KEY is not set; using an ephemeral random secret for this process."
    )
    return secrets.token_urlsafe(32)


@dataclass(frozen=True)
class Settings:
    app_name: str = "LeafGuard API"
    app_version: str = "0.1.0"
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./leafguard.db")
    jwt_secret_key: str = field(default_factory=_resolve_jwt_secret)
    jwt_algorithm: str = "HS256"
    session_expire_hours: int = int(os.getenv("SESSION_EXPIRE_HOURS", "8"))
    password_reset_expire_minutes: int = int(os.getenv("PASSWORD_RESET_EXPIRE_MINUTES", "60"))
    cors_origins: list[str] = field(default_factory=lambda: _parse_origins(os.getenv("CORS_ORIGINS")))
    media_store_dir: Path = Path(os.getenv("MEDIA_STORE_DIR", str(BASE_DIR / "media_store")))
    openweather_api_key: str = os.getenv("OPENWEATHER_API_KEY", "")
    openplant_api_key: str = os.getenv("OPENPLANT_API_KEY", "")
    timezone: str = "Europe/Istanbul"


settings = Settings()
