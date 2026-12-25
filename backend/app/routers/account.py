"""Account self-service — profile (name, avatar), stop renewal, freeze, delete.

Everything here acts only on the signed-in user. Freezing and deleting need the
password again. While a paid subscription still renews, freezing or deleting is refused
until renewal is stopped, so nobody is charged for an account they closed.
"""
from __future__ import annotations

import base64
import binascii
import logging
import re

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_current_user
from app.core.security import verify_password
from app.core.time import utcnow
from app.models.enums import SubscriptionStatus
from app.models.subscription import Subscription
from app.models.user import User
from app.services.billing import get_billing_provider

log = logging.getLogger("account.router")
router = APIRouter(prefix="/account", tags=["account"])

MAX_AVATAR_BYTES = 200 * 1024  # the browser sends ~20-60 KB after resizing to 256 px
_DATA_URL = re.compile(r"^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$")
_MAGIC = {
    "png": (b"\x89PNG\r\n\x1a\n",),
    "jpeg": (b"\xff\xd8\xff",),
    "webp": (b"RIFF",),
}
_RENEWING = {SubscriptionStatus.ACTIVE.value, SubscriptionStatus.TRIALING.value,
             SubscriptionStatus.PAST_DUE.value}


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=80)


class AvatarUpload(BaseModel):
    data_url: str = Field(max_length=MAX_AVATAR_BYTES * 2)


class PasswordConfirm(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class DeleteRequest(PasswordConfirm):
    confirm: str


class Ok(BaseModel):
    ok: bool = True


def _check_password(user: User, password: str) -> None:
    if not verify_password(password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong password")


async def _renewing_subscription(db: AsyncSession, user_id: int) -> Subscription | None:
    return await db.scalar(
        select(Subscription)
        .where(Subscription.user_id == user_id, Subscription.status.in_(_RENEWING))
        .order_by(Subscription.id.desc())
    )


async def _refuse_while_renewing(db: AsyncSession, user_id: int) -> None:
    sub = await _renewing_subscription(db, user_id)
    if sub is not None and not sub.cancel_at_period_end:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Your subscription still renews. Cancel it first.",
        )


@router.post("/profile", response_model=Ok)
async def update_profile(
    body: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    name = (body.display_name or "").strip()
    user.display_name = name or None
    await db.commit()
    return Ok()


@router.post("/avatar", response_model=Ok)
async def set_avatar(
    body: AvatarUpload,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    m = _DATA_URL.match(body.data_url.strip())
    if not m:
        raise HTTPException(status_code=422, detail="Use a PNG, JPEG or WebP image")
    kind, b64 = m.groups()
    try:
        raw = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=422, detail="The image could not be read") from exc
    if len(raw) > MAX_AVATAR_BYTES:
        raise HTTPException(status_code=413, detail="The image is too large")
    if not raw.startswith(_MAGIC[kind]):
        raise HTTPException(status_code=422, detail="The file is not the image type it claims")
    user.avatar = f"data:image/{kind};base64,{b64}"
    await db.commit()
    return Ok()


@router.post("/avatar/remove", response_model=Ok)
async def remove_avatar(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    user.avatar = None
    await db.commit()
    return Ok()


async def _set_renewal(db: AsyncSession, user: User, cancel: bool) -> Ok:
    sub = await _renewing_subscription(db, user.id)
    if sub is None or not sub.stripe_subscription_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active subscription")
    try:
        provider = get_billing_provider()
        await run_in_threadpool(
            provider.set_cancel_at_period_end,
            subscription_id=sub.stripe_subscription_id,
            cancel=cancel,
        )
    except Exception as exc:  # noqa: BLE001 — provider down or not configured
        log.exception("could not change renewal")
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY,
                            detail="The payment provider did not answer. Try again later.") from exc
    # The webhook confirms this too; setting it now keeps the page honest meanwhile.
    sub.cancel_at_period_end = cancel
    await db.commit()
    return Ok()


@router.post("/subscription/cancel", response_model=Ok)
async def cancel_subscription(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    return await _set_renewal(db, user, cancel=True)


@router.post("/subscription/resume", response_model=Ok)
async def resume_subscription(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    return await _set_renewal(db, user, cancel=False)


@router.post("/freeze", response_model=Ok)
async def freeze_account(
    body: PasswordConfirm,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    _check_password(user, body.password)
    await _refuse_while_renewing(db, user.id)
    user.deactivated_at = utcnow()
    await db.commit()
    return Ok()


@router.post("/delete", response_model=Ok)
async def delete_account(
    body: DeleteRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Ok:
    if body.confirm.strip().upper() != "DELETE":
        raise HTTPException(status_code=422, detail='Type DELETE to confirm')
    _check_password(user, body.password)
    await _refuse_while_renewing(db, user.id)
    await db.delete(user)  # subscriptions go with it (cascade)
    await db.commit()
    return Ok()
