"""Phase 5 — billing state sync + webhook-driven access flip.

Stripe's SDK is never called: a fake BillingProvider stands in so we test OUR logic —
the provider-agnostic snapshot -> subscriptions write and how it moves access level.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.security import hash_password
from app.main import app
from app.models.enums import SubscriptionStatus
from app.models.subscription import Subscription
from app.models.user import User
from app.services.billing import (
    apply_subscription_snapshot,
    get_billing_provider,
    plan_for_price_id,
)
from app.services.billing.base import BillingEvent, BillingProvider, SubscriptionSnapshot
from app.services.access import AccessLevel, resolve_access
from tests.conftest import auth

pytestmark = pytest.mark.asyncio

NOW = datetime.now(tz=timezone.utc)


async def test_plan_for_price_id_uses_configured_map():
    # Defaults map monthly -> price_monthly_todo (config.py).
    assert plan_for_price_id("price_monthly_todo") == "monthly"
    assert plan_for_price_id("price_yearly_todo") == "yearly"
    assert plan_for_price_id("nope") is None


async def _make_user(sm, *, email: str, trial_days_ago: int) -> int:
    async with sm() as s:
        u = User(email=email, password_hash=hash_password("password123"),
                 trial_start=NOW - timedelta(days=trial_days_ago))
        s.add(u)
        await s.commit()
        return u.id


async def _access_level(sm, user_id: int) -> AccessLevel:
    async with sm() as s:
        user = await s.scalar(
            select(User).where(User.id == user_id).options(selectinload(User.subscriptions))
        )
        return resolve_access(user, list(user.subscriptions)).level


async def test_apply_snapshot_creates_updates_and_moves_access(sessionmaker_):
    uid = await _make_user(sessionmaker_, email="exp@test.com", trial_days_ago=10)
    assert await _access_level(sessionmaker_, uid) == AccessLevel.EXPIRED

    # Active subscription created -> subscriber.
    async with sessionmaker_() as s:
        sub = await apply_subscription_snapshot(s, SubscriptionSnapshot(
            status=SubscriptionStatus.ACTIVE.value, user_id=uid,
            customer_id="cus_1", subscription_id="sub_1", plan="monthly",
            current_period_end=NOW + timedelta(days=30),
        ))
        assert sub is not None and sub.user_id == uid
    assert await _access_level(sessionmaker_, uid) == AccessLevel.SUBSCRIBER

    # Payment fails -> past_due -> trimmed again (resolved by customer id, no user_id).
    async with sessionmaker_() as s:
        await apply_subscription_snapshot(s, SubscriptionSnapshot(
            status=SubscriptionStatus.PAST_DUE.value, customer_id="cus_1", subscription_id="sub_1",
        ))
    assert await _access_level(sessionmaker_, uid) == AccessLevel.EXPIRED

    # Still the SAME row (upsert on subscription id), not a duplicate.
    async with sessionmaker_() as s:
        rows = (await s.scalars(select(Subscription).where(Subscription.user_id == uid))).all()
        assert len(rows) == 1 and rows[0].status == SubscriptionStatus.PAST_DUE.value


async def test_apply_snapshot_unresolvable_is_ignored(sessionmaker_):
    async with sessionmaker_() as s:
        result = await apply_subscription_snapshot(s, SubscriptionSnapshot(
            status=SubscriptionStatus.ACTIVE.value, customer_id="cus_unknown",
            subscription_id="sub_unknown",
        ))
        assert result is None


# --- webhook integration via a fake provider ---------------------------------
class _FakeProvider(BillingProvider):
    name = "fake"

    def __init__(self, event: BillingEvent | None = None, raise_value: str | None = None):
        self._event = event
        self._raise = raise_value

    def create_checkout(self, **kw):  # pragma: no cover - not used here
        raise NotImplementedError

    def create_portal(self, **kw):  # pragma: no cover
        raise NotImplementedError

    def parse_event(self, payload: bytes, signature: str | None) -> BillingEvent | None:
        if self._raise:
            raise ValueError(self._raise)
        return self._event


async def test_webhook_flips_access_to_subscriber(client, sessionmaker_):
    reg = await client.post("/api/auth/register",
                            json={"email": "buyer@test.com", "password": "password123"})
    token = reg.json()["access_token"]
    uid = (await client.get("/api/auth/me", headers=auth(token))).json()["user"]["id"]

    event = BillingEvent(
        type="customer.subscription.created",
        snapshot=SubscriptionSnapshot(
            status=SubscriptionStatus.ACTIVE.value, user_id=uid,
            customer_id="cus_hook", subscription_id="sub_hook", plan="yearly",
            current_period_end=NOW + timedelta(days=365),
        ),
    )
    app.dependency_overrides[get_billing_provider] = lambda: _FakeProvider(event=event)
    try:
        r = await client.post("/api/webhooks/stripe", content=b"{}",
                              headers={"Stripe-Signature": "t=1,v1=x"})
        assert r.status_code == 200 and r.json()["handled"] is True

        me = (await client.get("/api/auth/me", headers=auth(token))).json()
        assert me["access_level"] == "subscriber"
        assert me["subscription_status"] == "active"
        assert me["subscription_plan"] == "yearly"
    finally:
        app.dependency_overrides.pop(get_billing_provider, None)


async def test_webhook_bad_signature_is_400(client):
    app.dependency_overrides[get_billing_provider] = lambda: _FakeProvider(raise_value="bad sig")
    try:
        r = await client.post("/api/webhooks/stripe", content=b"{}",
                              headers={"Stripe-Signature": "bad"})
        assert r.status_code == 400
    finally:
        app.dependency_overrides.pop(get_billing_provider, None)


async def test_checkout_requires_auth(client):
    r = await client.post("/api/billing/checkout", json={"plan": "monthly"})
    assert r.status_code == 401
