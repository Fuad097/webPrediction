"""FastAPI dependencies: auth + access context.

`get_current_user_optional` lets guests browse (returns None on no/invalid token);
`get_current_user` requires a valid token (401 otherwise). `get_access_context`
resolves the guest/trial/subscriber/expired level — eagerly loading the user's
subscriptions — so routers and serializers share one source of truth.
"""
from __future__ import annotations

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.db import get_db
from app.core.security import decode_access_token
from app.models.user import User
from app.services.access import AccessContext, resolve_access

# auto_error=False so a missing header yields None (guest) instead of a 403.
_bearer = HTTPBearer(auto_error=False)


async def _load_user(db: AsyncSession, user_id: int) -> User | None:
    return await db.scalar(
        select(User).where(User.id == user_id).options(selectinload(User.subscriptions))
    )


async def get_current_user_optional(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if creds is None:
        return None
    try:
        payload = decode_access_token(creds.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    user = await _load_user(db, user_id)
    if user is None or not user.is_active or user.deactivated_at is not None:
        return None
    return user


async def get_current_user(
    user: User | None = Depends(get_current_user_optional),
) -> User:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


async def get_access_context(
    user: User | None = Depends(get_current_user_optional),
) -> AccessContext:
    # Subscriptions were eager-loaded in _load_user, so no extra query here.
    subs = list(user.subscriptions) if user is not None else []
    return resolve_access(user, subs)
