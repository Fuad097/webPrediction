"""Stripe implementation of BillingProvider.

Maps our plan names to configured price ids, creates Checkout/Portal sessions, and
normalizes subscription webhooks into our SubscriptionSnapshot. Nothing here logs the
secret key or webhook secret. The 3-day trial is handled app-side at signup (no card),
so checkout creates a normal paid subscription with no Stripe trial.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

import stripe

from app.core.config import settings
from app.models.enums import SubscriptionStatus
from app.models.user import User
from app.services.billing.base import (
    BillingEvent,
    BillingProvider,
    CheckoutResult,
    PortalResult,
    SubscriptionSnapshot,
)

log = logging.getLogger("billing.stripe")

# Stripe subscription.status -> our SubscriptionStatus value.
_STATUS_MAP = {
    "active": SubscriptionStatus.ACTIVE.value,
    "trialing": SubscriptionStatus.TRIALING.value,
    "past_due": SubscriptionStatus.PAST_DUE.value,
    "unpaid": SubscriptionStatus.PAST_DUE.value,
    "canceled": SubscriptionStatus.CANCELED.value,
    "incomplete": SubscriptionStatus.INCOMPLETE.value,
    "incomplete_expired": SubscriptionStatus.CANCELED.value,
    "paused": SubscriptionStatus.PAST_DUE.value,
}

# Subscription-shaped events we act on.
_SUBSCRIPTION_EVENTS = {
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
}


def _ts(value: int | None) -> datetime | None:
    return datetime.fromtimestamp(value, tz=timezone.utc) if value else None


class StripeProvider(BillingProvider):
    name = "stripe"

    def __init__(self) -> None:
        if not settings.stripe_secret_key:
            log.warning("STRIPE_SECRET_KEY is not set — Stripe calls will fail until configured")
        stripe.api_key = settings.stripe_secret_key

    # ---- outbound ----
    def create_checkout(
        self, *, user: User, plan: str, price_id: str,
        success_url: str, cancel_url: str, customer_id: str | None = None,
    ) -> CheckoutResult:
        params: dict = {
            "mode": "subscription",
            "line_items": [{"price": price_id, "quantity": 1}],
            "success_url": success_url,
            "cancel_url": cancel_url,
            "client_reference_id": str(user.id),
            # user_id travels with the subscription so webhooks can resolve the account.
            "subscription_data": {"metadata": {"user_id": str(user.id), "plan": plan}},
            "metadata": {"user_id": str(user.id), "plan": plan},
        }
        if customer_id:
            params["customer"] = customer_id
        else:
            params["customer_email"] = user.email
        session = stripe.checkout.Session.create(**params)
        return CheckoutResult(
            url=session.url,
            provider_session_id=session.id,
            customer_id=session.get("customer"),
        )

    def create_portal(self, *, customer_id: str, return_url: str) -> PortalResult:
        session = stripe.billing_portal.Session.create(
            customer=customer_id, return_url=return_url
        )
        return PortalResult(url=session.url)

    # ---- inbound ----
    def set_cancel_at_period_end(self, *, subscription_id: str, cancel: bool) -> None:
        stripe.Subscription.modify(subscription_id, cancel_at_period_end=cancel)

    def parse_event(self, payload: bytes, signature: str | None) -> BillingEvent | None:
        if not settings.stripe_webhook_secret:
            raise ValueError("STRIPE_WEBHOOK_SECRET is not configured")
        try:
            event = stripe.Webhook.construct_event(
                payload, signature, settings.stripe_webhook_secret
            )
        except (ValueError, stripe.error.SignatureVerificationError) as exc:
            raise ValueError("invalid Stripe webhook signature") from exc

        etype = event["type"]
        if etype in _SUBSCRIPTION_EVENTS:
            return BillingEvent(type=etype, snapshot=self._snapshot_from_subscription(
                event["data"]["object"],
                forced_status=(SubscriptionStatus.CANCELED.value
                               if etype == "customer.subscription.deleted" else None),
            ))
        if etype == "invoice.payment_failed":
            obj = event["data"]["object"]
            return BillingEvent(type=etype, snapshot=SubscriptionSnapshot(
                status=SubscriptionStatus.PAST_DUE.value,
                customer_id=obj.get("customer"),
                subscription_id=obj.get("subscription"),
            ))
        log.info("ignoring unhandled Stripe event %s", etype)
        return None

    def _snapshot_from_subscription(self, sub: dict, forced_status: str | None = None) -> SubscriptionSnapshot:
        items = (sub.get("items") or {}).get("data") or []
        price_id = items[0]["price"]["id"] if items else None
        from app.services.billing.service import plan_for_price_id

        meta = sub.get("metadata") or {}
        user_id = meta.get("user_id")
        return SubscriptionSnapshot(
            status=forced_status or _STATUS_MAP.get(sub.get("status", ""), SubscriptionStatus.INCOMPLETE.value),
            user_id=int(user_id) if user_id else None,
            customer_id=sub.get("customer"),
            subscription_id=sub.get("id"),
            plan=meta.get("plan") or plan_for_price_id(price_id),
            current_period_end=_ts(sub.get("current_period_end")),
            cancel_at_period_end=bool(sub.get("cancel_at_period_end")),
        )
