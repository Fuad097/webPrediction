"""Auth router — register, login (JWT), current user.

Registration starts the free 3-day full-report trial (no card): `trial_start` is set
to now at creation (model default), and the access layer derives the trial window from
it (services/access.py). Passwords are Argon2-hashed; the JWT carries the user id.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_access_context, get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    MeResponse,
    ReactivateRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from app.services.access import AccessContext

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    email = body.email.lower()
    exists = await db.scalar(select(User).where(User.email == email))
    if exists is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Email already registered"
        )
    user = User(email=email, password_hash=hash_password(body.password))
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return TokenResponse(access_token=create_access_token(user.id))


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    user = await db.scalar(select(User).where(User.email == body.email.lower()))
    # Verify even when the user is missing is unnecessary; a generic error avoids
    # leaking which emails exist.
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")
    if user.deactivated_at is not None:
        # The password was right; the UI offers to reactivate instead of signing in.
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="account_frozen")
    return TokenResponse(access_token=create_access_token(user.id))


@router.post("/reactivate", response_model=TokenResponse)
async def reactivate(body: ReactivateRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    """Unfreeze an account the owner froze. Needs the password, like signing in."""
    user = await db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password"
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")
    user.deactivated_at = None
    await db.commit()
    return TokenResponse(access_token=create_access_token(user.id))


@router.get("/me", response_model=MeResponse)
async def me(
    user: User = Depends(get_current_user),
    ctx: AccessContext = Depends(get_access_context),
) -> MeResponse:
    sub = ctx.subscription
    return MeResponse(
        user=UserOut.model_validate(user),
        access_level=ctx.level.value,
        tier=ctx.tier,
        is_full_access=ctx.is_full_access,
        trial_active=ctx.trial_active,
        trial_ends_at=ctx.trial_ends_at,
        subscription_status=sub.status if sub else None,
        subscription_plan=sub.plan if sub else None,
        current_period_end=sub.current_period_end if sub else None,
        cancel_at_period_end=bool(sub.cancel_at_period_end) if sub else False,
    )
