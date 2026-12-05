"""Authentication and account management REST endpoints."""

from fastapi import APIRouter, Body, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_auth_context, get_current_user
from app.models.user import User, UserSession
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    DeleteAccountRequest,
    LoginRequest,
    OkResponse,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    RegisterRequest,
    UpdateProfileRequest,
    UserOut,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    return auth_service.register_owner(db, payload)


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return auth_service.login_user(db, payload)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    auth: tuple[User, UserSession] = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _, session = auth
    auth_service.logout_session(db, session)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return auth_service.to_user_out(user)


@router.patch("/me", response_model=UserOut)
def update_me(
    payload: UpdateProfileRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return auth_service.update_profile(db, user, payload)


@router.delete("/me", response_model=OkResponse)
def delete_me(
    payload: DeleteAccountRequest = Body(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.delete_account(db, user, payload)
    return OkResponse(ok=True)


@router.post("/password/change", response_model=OkResponse)
def change_password(
    payload: ChangePasswordRequest,
    auth: tuple[User, UserSession] = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    user, session = auth
    auth_service.change_password(db, user, session, payload)
    return OkResponse(ok=True)


@router.post("/password-reset/request", response_model=OkResponse)
def request_password_reset(payload: PasswordResetRequest, db: Session = Depends(get_db)):
    auth_service.request_password_reset(db, payload.email)
    return OkResponse(ok=True)


@router.post("/password-reset/confirm", response_model=OkResponse)
def confirm_password_reset(payload: PasswordResetConfirmRequest, db: Session = Depends(get_db)):
    auth_service.confirm_password_reset(db, payload)
    return OkResponse(ok=True)
