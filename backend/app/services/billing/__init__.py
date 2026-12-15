"""Provider-agnostic billing.

Subscription status is the source of truth in OUR `subscriptions` table (updated by
provider webhooks), so Stripe is just the first `BillingProvider`. A local method
(m10 / bank gateway / USDT) can be added later as another provider without touching the
access layer — it only reads `subscriptions`.
"""
from app.services.billing.base import (  # noqa: F401
    BillingEvent,
    BillingProvider,
    CheckoutResult,
    PortalResult,
    SubscriptionSnapshot,
)
from app.services.billing.service import (  # noqa: F401
    apply_subscription_snapshot,
    get_billing_provider,
    plan_for_price_id,
)
