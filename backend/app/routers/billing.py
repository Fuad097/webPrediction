"""Billing router — checkout, customer portal, provider webhook.

Checkout and portal require auth; the webhook is public but signature-verified by the
provider. All provider network calls run in a threadpool so the blocking SDK never
stalls the event loop. Subscription state is written only by the webhook path, keeping
our `subscriptions` table the source of truth (BUILD_PROMPT Phase 5).
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.billing import CheckoutRequest, CheckoutResponse, PortalResponse
from app.services.billing import apply_subscription_snapshot, get_billing_provider
from app.services.billing.base import BillingProvider

log = logging.getLogger("billing.router")

router = APIRouter(tags=["billing"])


async def _latest_customer_id(db: AsyncSession, user_id: int) -> str | None:
    return await db.scalar(
        select(Subscription.stripe_customer_id)
        .where(Subscription.user_id == user_id, Subscription.stripe_customer_id.isnot(None))
        .order_by(Subscription.id.desc())
    )


@router.post("/billing/checkout", response_model=CheckoutResponse)
async def start_checkout(
    body: CheckoutRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    provider: BillingProvider = Depends(get_billing_provider),
) -> CheckoutResponse:
    price_id = settings.plan_price_ids.get(body.plan.value)
    if not price_id:
        raise HTTPException(status_code=500, detail=f"No price configured for plan {body.plan.value}")

    customer_id = await _latest_customer_id(db, user.id)
    try:
        result = await run_in_threadpool(
            provider.create_checkout,
            user=user,
            plan=body.plan.value,
            price_id=price_id,
            success_url=settings.checkout_success_url,
            cancel_url=settings.checkout_cancel_url,
            customer_id=customer_id,
        )
    except Exception as exc:  # noqa: BLE001 — surface provider errors as 502
        log.exception("checkout creation failed")
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY,
                            detail="Could not start checkout") from exc
    return CheckoutResponse(url=result.url)


@router.get("/billing/portal", response_model=PortalResponse)
async def customer_portal(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    provider: BillingProvider = Depends(get_billing_provider),
) -> PortalResponse:
    customer_id = await _latest_customer_id(db, user.id)
    if not customer_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="No billing account yet — subscribe first")
    try:
        result = await run_in_threadpool(
            provider.create_portal,
            customer_id=customer_id,
            return_url=settings.checkout_success_url,
        )
    except Exception as exc:  # noqa: BLE001
        log.exception("portal creation failed")
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY,
                            detail="Could not open billing portal") from exc
    return PortalResponse(url=result.url)


@router.post("/webhooks/stripe")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
    db: AsyncSession = Depends(get_db),
    provider: BillingProvider = Depends(get_billing_provider),
) -> dict:
    payload = await request.body()
    try:
        event = provider.parse_event(payload, stripe_signature)
    except ValueError as exc:
        # Bad signature / unparseable — 400 so the provider retries only real failures.
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if event is None or event.snapshot is None:
        return {"received": True, "handled": False}

    sub = await apply_subscription_snapshot(db, event.snapshot)
    return {"received": True, "handled": sub is not None, "event": event.type}
