"""Authentication, session management, and account business logic."""

from datetime import datetime, timedelta, timezone
import logging
import math
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import (
    CITIES,
    EMAIL_RE,
    LOGIN_LOCK_SECONDS,
    MAX_FAILED_LOGIN_ATTEMPTS,
    PASSWORD_MAX,
    PASSWORD_MIN,
)
from app.core.exceptions import AppError
from app.core.security import (
    create_access_token,
    ensure_utc,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.models.case import DiseaseDiagnosis, MediaPurgeQueue
from app.models.plant import Plant
from app.models.swap import SeedlingSwapListing
from app.models.user import PasswordResetToken, User, UserSession
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    DeleteAccountRequest,
    LoginRequest,
    PasswordResetConfirmRequest,
    RegisterRequest,
    UpdateProfileRequest,
    UserOut,
)

logger = logging.getLogger(__name__)
_PURGE_DELAY = timedelta(hours=24)


def to_user_out(user: User) -> UserOut:
    """Serialize a User ORM instance into the frontend-expected UserOut shape."""
    created_ms = int(ensure_utc(user.created_at).timestamp() * 1000)
    return UserOut(
        id=user.id,
        email=user.email,
        role=user.role,
        displayName=user.display_name,
        cityId=user.city_id,
        createdAt=created_ms,
    )


def _validate_password_length(password: str, field_name: str = "password") -> None:
    length = len(password)
    if length < PASSWORD_MIN:
        raise AppError(code="validation", status_code=422, fields={field_name: "validation.passwordMin"})
    if length > PASSWORD_MAX:
        raise AppError(code="validation", status_code=422, fields={field_name: "validation.passwordMax"})


def _issue_session(db: Session, user: User) -> AuthResponse:
    token, jti, expires_at = create_access_token(user.id, user.role)
    db.add(UserSession(user_id=user.id, jti=jti, expires_at=expires_at, revoked=False))
    db.commit()
    db.refresh(user)
    return AuthResponse(token=token, user=to_user_out(user))


def register_owner(db: Session, data: RegisterRequest) -> AuthResponse:
    """Register a new plant owner account (role is always forced to 'owner')."""
    email = data.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise AppError(code="validation", status_code=422, fields={"email": "validation.email"})

    _validate_password_length(data.password, "password")

    if not data.kvkkAck:
        raise AppError(code="validation", status_code=422, fields={"kvkk": "validation.kvkk"})

    existing = db.query(User).filter(User.email == email).first()
    if existing is not None:
        raise AppError(code="registration_failed", status_code=409)

    display_name = email.split("@", 1)[0][:20] or "Owner"
    user = User(
        email=email,
        role="owner",
        display_name=display_name,
        city_id=None,
        password_hash=hash_password(data.password),
        kvkk_consent=True,
    )
    db.add(user)
    db.flush()
    return _issue_session(db, user)


def login_user(db: Session, data: LoginRequest) -> AuthResponse:
    """Authenticate user with brute-force lockout protection."""
    email = data.email.strip().lower()
    now = datetime.now(timezone.utc)
    user = db.query(User).filter(User.email == email).first()

    if user is not None and user.locked_until is not None:
        locked_until = ensure_utc(user.locked_until)
        if locked_until > now:
            retry_after = max(1, math.ceil((locked_until - now).total_seconds()))
            raise AppError(
                code="too_many_attempts",
                status_code=429,
                headers={"Retry-After": str(retry_after)},
            )

    if user is None or not verify_password(data.password, user.password_hash):
        if user is not None:
            user.failed_login_count += 1
            if user.failed_login_count >= MAX_FAILED_LOGIN_ATTEMPTS:
                user.failed_login_count = 0
                user.locked_until = now + timedelta(seconds=LOGIN_LOCK_SECONDS)
                db.commit()
                raise AppError(
                    code="too_many_attempts",
                    status_code=429,
                    headers={"Retry-After": str(LOGIN_LOCK_SECONDS)},
                )
            db.commit()
        raise AppError(code="invalid_credentials", status_code=401)

    user.failed_login_count = 0
    user.locked_until = None
    return _issue_session(db, user)


def logout_session(db: Session, session: UserSession) -> None:
    """Revoke the current JWT session."""
    session.revoked = True
    db.commit()


def update_profile(db: Session, user: User, data: UpdateProfileRequest) -> UserOut:
    """Update cityId (nullable) and/or displayName for the current user."""
    fields_set = data.model_fields_set
    if "cityId" in fields_set:
        if data.cityId is not None and data.cityId not in CITIES:
            raise AppError(code="validation", status_code=422, fields={"cityId": "validation.required"})
        user.city_id = data.cityId

    if "displayName" in fields_set:
        name = (data.displayName or "").strip()
        if not name or len(name) > 30:
            raise AppError(code="validation", status_code=422, fields={"displayName": "validation.displayName"})
        user.display_name = name

    db.commit()
    db.refresh(user)
    return to_user_out(user)


def change_password(
    db: Session, user: User, current_session: UserSession, data: ChangePasswordRequest
) -> None:
    """Change user password and revoke all other active sessions."""
    if not verify_password(data.current, user.password_hash):
        raise AppError(code="validation", status_code=422, fields={"current": "validation.currentPassword"})

    _validate_password_length(data.next, "next")
    user.password_hash = hash_password(data.next)

    other_sessions = (
        db.query(UserSession)
        .filter(
            UserSession.user_id == user.id,
            UserSession.id != current_session.id,
            UserSession.revoked.is_(False),
        )
        .all()
    )
    for s in other_sessions:
        s.revoked = True

    db.commit()


def request_password_reset(db: Session, email_raw: str) -> None:
    """Create a reset token if account exists; never reveal account existence."""
    email = email_raw.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        return

    raw_token, token_digest = generate_reset_token()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.password_reset_expire_minutes)
    db.add(PasswordResetToken(user_id=user.id, token_hash=token_digest, expires_at=expires_at))
    db.commit()
    # SMTP is not configured in this environment; log reset token for local/dev verification.
    logger.info("Password reset requested for user_id=%s token=%s", user.id, raw_token)


def confirm_password_reset(db: Session, data: PasswordResetConfirmRequest) -> None:
    """Consume a valid password reset token, update password, and revoke all sessions."""
    token_digest = hash_reset_token(data.token.strip())
    record = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_digest).first()
    now = datetime.now(timezone.utc)
    if record is None or record.used or ensure_utc(record.expires_at) <= now:
        raise AppError(code="reset_invalid", status_code=400)

    _validate_password_length(data.password, "password")
    user = db.get(User, record.user_id)
    if user is None:
        raise AppError(code="reset_invalid", status_code=400)

    user.password_hash = hash_password(data.password)
    record.used = True

    active_sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id, UserSession.revoked.is_(False))
        .all()
    )
    for s in active_sessions:
        s.revoked = True

    db.commit()


def _unlink_if_exists(relative_path: str | None) -> None:
    if not relative_path:
        return
    target = (settings.media_store_dir / relative_path).resolve()
    media_root = settings.media_store_dir.resolve()
    if media_root in target.parents and target.is_file():
        target.unlink(missing_ok=True)


def delete_account(db: Session, user: User, data: DeleteAccountRequest) -> None:
    """Delete user account, revoke case photos immediately, and queue physical purge."""
    if not verify_password(data.password, user.password_hash):
        raise AppError(code="validation", status_code=422, fields={"password": "validation.currentPassword"})

    now = datetime.now(timezone.utc)
    cases = db.query(DiseaseDiagnosis).filter(DiseaseDiagnosis.owner_id == user.id).all()
    for c in cases:
        if c.image_path:
            db.add(MediaPurgeQueue(file_path=c.image_path, purge_at=now + _PURGE_DELAY, purged=False))

    plants = db.query(Plant).filter(Plant.owner_id == user.id).all()
    for p in plants:
        _unlink_if_exists(p.photo_path)

    listings = db.query(SeedlingSwapListing).filter(SeedlingSwapListing.owner_id == user.id).all()
    for l in listings:
        _unlink_if_exists(l.photo_path)

    db.delete(user)
    db.commit()
