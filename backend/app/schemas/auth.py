"""Auth schemas — register / login / token / current user."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    role: str
    created_at: datetime
    trial_start: datetime
    display_name: str | None = None
    avatar: str | None = None


class MeResponse(BaseModel):
    """`/auth/me` — the account plus its derived access state (for the UI)."""

    user: UserOut
    access_level: str          # detailed internal state: trial | subscriber | expired
    tier: str                  # the 3 content tiers the UI gates on: guest | free | pro
    is_full_access: bool
    trial_active: bool
    trial_ends_at: datetime | None = None
    subscription_status: str | None = None
    subscription_plan: str | None = None
    current_period_end: datetime | None = None
    cancel_at_period_end: bool = False


class ReactivateRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
