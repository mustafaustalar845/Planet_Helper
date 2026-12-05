"""Pydantic schemas for authentication and account management."""

from pydantic import BaseModel, ConfigDict


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    email: str = ""
    password: str = ""
    kvkkAck: bool = False


class LoginRequest(BaseModel):
    email: str = ""
    password: str = ""


class UpdateProfileRequest(BaseModel):
    cityId: str | None = None
    displayName: str | None = None


class DeleteAccountRequest(BaseModel):
    password: str = ""


class ChangePasswordRequest(BaseModel):
    current: str = ""
    next: str = ""


class PasswordResetRequest(BaseModel):
    email: str = ""


class PasswordResetConfirmRequest(BaseModel):
    token: str = ""
    password: str = ""


class UserOut(BaseModel):
    id: int
    email: str
    role: str
    displayName: str
    cityId: str | None
    createdAt: int


class AuthResponse(BaseModel):
    token: str
    user: UserOut


class OkResponse(BaseModel):
    ok: bool = True
