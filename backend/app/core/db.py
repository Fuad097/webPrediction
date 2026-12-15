"""Database base + session.

`Base` has **no** import-time dependency on settings, so the ORM models and Alembic
can be imported without constructing the app config. The async engine/session are
created lazily on first use (the app runtime), keeping migrations usable in minimal
environments (e.g. `alembic` pointed at a URL via env var).
"""
from __future__ import annotations

from collections.abc import AsyncGenerator
from functools import lru_cache

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


@lru_cache
def get_engine() -> AsyncEngine:
    # Imported lazily so merely importing models/Base never requires app settings.
    from app.core.config import settings

    url = settings.async_database_url
    kwargs: dict = {"future": True}
    if not url.startswith("sqlite"):
        kwargs["pool_pre_ping"] = True
    return create_async_engine(url, **kwargs)


@lru_cache
def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(
        bind=get_engine(), expire_on_commit=False, autoflush=False
    )


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency: yields a session and always closes it."""
    async with get_sessionmaker()() as session:
        yield session
