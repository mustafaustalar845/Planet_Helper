"""FastAPI authentication and RBAC dependencies."""

from datetime import datetime, timezone

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import decode_access_token, ensure_utc
from app.models.user import User, UserSession


def get_auth_context(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> tuple[User, UserSession]:
    """Validate Bearer JWT and active database session."""
    if not authorization or not authorization.startswith("Bearer "):
        raise AppError(code="session_expired", status_code=401)

    token = authorization.removeprefix("Bearer ").strip()
    payload = decode_access_token(token)
    if not payload or not payload.get("sub") or not payload.get("jti"):
        raise AppError(code="session_expired", status_code=401)

    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError):
        raise AppError(code="session_expired", status_code=401)

    session = (
        db.query(UserSession)
        .filter(UserSession.jti == payload["jti"], UserSession.user_id == user_id)
        .first()
    )
    now = datetime.now(timezone.utc)
    if not session or session.revoked or ensure_utc(session.expires_at) <= now:
        raise AppError(code="session_expired", status_code=401)

    user = db.get(User, user_id)
    if not user:
        raise AppError(code="session_expired", status_code=401)

    return user, session


def get_current_user(auth: tuple[User, UserSession] = Depends(get_auth_context)) -> User:
    """Return the authenticated user regardless of role."""
    return auth[0]


def require_owner(user: User = Depends(get_current_user)) -> User:
    """Restrict endpoint access to plant_owner accounts."""
    if user.role != "owner":
        raise AppError(code="forbidden", status_code=403)
    return user


def require_expert(user: User = Depends(get_current_user)) -> User:
    """Restrict endpoint access to provisioned expert accounts."""
    if user.role != "expert":
        raise AppError(code="forbidden", status_code=403)
    return user
