"""`users` — accounts. Trial window is derived from `trial_start` + TRIAL_DAYS."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.core.time import utcnow
from app.models.enums import UserRole

if TYPE_CHECKING:
    from app.models.subscription import Subscription


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))

    role: Mapped[str] = mapped_column(String(16), default=UserRole.USER.value)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # Free full-report trial starts at signup (no card). Access logic in Phase 4.
    trial_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    # Profile. The avatar is a small image the browser has already cropped and resized
    # (a data URL, capped in the account router), so no file storage is needed.
    display_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    avatar: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Set when the owner freezes the account; signing in again with the password and
    # choosing to reactivate clears it. Separate from `is_active`, which is an admin block.
    deactivated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    subscriptions: Mapped[list["Subscription"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
