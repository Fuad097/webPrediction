"""`subscriptions` — source of truth for paid access (updated by billing webhooks).

Provider-agnostic: `provider` defaults to "stripe" but the Stripe-specific ids are
nullable so a future local method (m10 / bank gateway / USDT) can reuse the table.
"""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.core.time import utcnow
from app.models.enums import PlanInterval, SubscriptionStatus

if TYPE_CHECKING:
    from app.models.user import User


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )

    provider: Mapped[str] = mapped_column(String(16), default="stripe")
    plan: Mapped[str] = mapped_column(String(16), default=PlanInterval.MONTHLY.value)
    status: Mapped[str] = mapped_column(
        String(16), default=SubscriptionStatus.INCOMPLETE.value, index=True
    )

    current_period_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancel_at_period_end: Mapped[bool] = mapped_column(default=False)

    # Provider refs (nullable so non-Stripe providers can populate their own).
    stripe_customer_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    stripe_subscription_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, unique=True
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship(back_populates="subscriptions")

    __table_args__ = (Index("ix_subscriptions_user_status", "user_id", "status"),)
