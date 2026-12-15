"""Billing service — provider factory + the DB state sync.

`apply_subscription_snapshot` is the provider-agnostic write path: given a normalized
snapshot from any provider's webhook, it upserts the one `subscriptions` row (keyed by
the provider subscription id) so our table stays the source of truth for access.
"""
from __future__ import annotations

import logging
from functools import lru_cache

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.subscription import Subscription
from app.services.billing.base import BillingProvider, SubscriptionSnapshot

log = logging.getLogger("billing.service")


def plan_for_price_id(price_id: str | None) -> str | None:
    """Reverse the configured plan->price map (price id -> our plan name)."""
    if not price_id:
        return None
    for plan, pid in settings.plan_price_ids.items():
        if pid == price_id:
            return plan
    return None


@lru_cache
def get_billing_provider() -> BillingProvider:
    """Construct the configured provider (BILLING_PROVIDER). Stripe is the default."""
    provider = settings.billing_provider.lower()
    if provider == "stripe":
        from app.services.billing.stripe_provider import StripeProvider

        return StripeProvider()
    raise ValueError(f"unknown BILLING_PROVIDER: {settings.billing_provider!r}")


async def _find_subscription(
    db: AsyncSession, snap: SubscriptionSnapshot
) -> Subscription | None:
    if snap.subscription_id:
        found = await db.scalar(
            select(Subscription).where(
                Subscription.stripe_subscription_id == snap.subscription_id
            )
        )
        if found:
            return found
    if snap.customer_id:
        return await db.scalar(
            select(Subscription)
            .where(Subscription.stripe_customer_id == snap.customer_id)
            .order_by(Subscription.id.desc())
        )
    return None


async def _resolve_user_id(
    db: AsyncSession, snap: SubscriptionSnapshot, existing: Subscription | None
) -> int | None:
    if snap.user_id is not None:
        return snap.user_id
    if existing is not None:
        return existing.user_id
    if snap.customer_id:
        row = await db.scalar(
            select(Subscription).where(Subscription.stripe_customer_id == snap.customer_id)
        )
        if row:
            return row.user_id
    return None


async def apply_subscription_snapshot(
    db: AsyncSession, snap: SubscriptionSnapshot
) -> Subscription | None:
    """Upsert the subscriptions row for this snapshot. Returns it, or None if unresolvable."""
    existing = await _find_subscription(db, snap)
    user_id = await _resolve_user_id(db, snap, existing)
    if user_id is None:
        # Can't attribute this event to a user yet — safe to ignore (e.g. an invoice
        # for a subscription we never recorded). Logged without any secret.
        log.warning(
            "could not resolve user for subscription event (sub=%s customer=%s)",
            snap.subscription_id, snap.customer_id,
        )
        return None

    sub = existing or Subscription(user_id=user_id, provider="stripe")
    sub.user_id = user_id
    sub.status = snap.status
    if snap.plan:
        sub.plan = snap.plan
    if snap.subscription_id:
        sub.stripe_subscription_id = snap.subscription_id
    if snap.customer_id:
        sub.stripe_customer_id = snap.customer_id
    if snap.current_period_end is not None:
        sub.current_period_end = snap.current_period_end
    sub.cancel_at_period_end = snap.cancel_at_period_end

    if existing is None:
        db.add(sub)
    await db.commit()
    await db.refresh(sub)
    log.info("subscription %s -> status=%s plan=%s", sub.stripe_subscription_id, sub.status, sub.plan)
    return sub
