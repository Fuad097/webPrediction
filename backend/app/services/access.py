"""Access level — the single source of truth for who sees the full report.

Three levels from the BUILD_PROMPT, plus EXPIRED (an account whose free trial ended
with no active subscription — trimmed again, like a guest):

    GUEST      no account                              -> score only
    TRIAL      now < trial_start + TRIAL_DAYS          -> full report
    SUBSCRIBER active/trialing subscription            -> full report
    EXPIRED    account, trial over, not subscribed     -> score only

`is_full_access` collapses that to the one decision the serializers need. This is
enforced server-side only; the client is never trusted.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import Enum

from app.core.config import settings
from app.core.time import as_utc, utcnow
from app.models.enums import SubscriptionStatus
from app.models.subscription import Subscription
from app.models.user import User

_ACTIVE_SUB_STATUSES = {SubscriptionStatus.ACTIVE.value, SubscriptionStatus.TRIALING.value}


class AccessLevel(str, Enum):
    GUEST = "guest"
    TRIAL = "trial"
    SUBSCRIBER = "subscriber"
    EXPIRED = "expired"


@dataclass(frozen=True)
class AccessContext:
    """Resolved access state for the current request."""

    user: User | None
    level: AccessLevel
    trial_ends_at: datetime | None = None
    subscription: Subscription | None = None

    @property
    def is_full_access(self) -> bool:
        return self.level in (AccessLevel.TRIAL, AccessLevel.SUBSCRIBER)

    @property
    def tier(self) -> str:
        """Collapse the internal level to the 3 content tiers the UI gates on.

        trial/subscriber -> 'pro' (full report); a registered account whose trial
        ended with no subscription -> 'free' (1X2 + BTTS/OU); no account -> 'guest'.
        """
        if self.level in (AccessLevel.TRIAL, AccessLevel.SUBSCRIBER):
            return "pro"
        if self.level == AccessLevel.EXPIRED:
            return "free"
        return "guest"

    @property
    def trial_active(self) -> bool:
        return self.level == AccessLevel.TRIAL


def trial_end(user: User) -> datetime:
    return as_utc(user.trial_start) + timedelta(days=settings.trial_days)


def is_subscription_active(sub: Subscription, now: datetime | None = None) -> bool:
    now = now or utcnow()
    if sub.status not in _ACTIVE_SUB_STATUSES:
        return False
    # A missing period end is treated as active (e.g. just-created trialing sub).
    end = as_utc(sub.current_period_end)
    return end is None or end > now


def pick_active_subscription(
    subs: list[Subscription], now: datetime | None = None
) -> Subscription | None:
    now = now or utcnow()
    active = [s for s in subs if is_subscription_active(s, now)]
    if not active:
        return None
    # Prefer the one that lasts longest (period end furthest out; None = open-ended).
    return max(
        active,
        key=lambda s: as_utc(s.current_period_end) or datetime.max.replace(tzinfo=now.tzinfo),
    )


def resolve_access(
    user: User | None, subs: list[Subscription] | None = None, now: datetime | None = None
) -> AccessContext:
    now = now or utcnow()
    if user is None:
        return AccessContext(user=None, level=AccessLevel.GUEST)

    active = pick_active_subscription(subs or [], now)
    if active is not None:
        return AccessContext(
            user=user, level=AccessLevel.SUBSCRIBER, subscription=active,
            trial_ends_at=trial_end(user),
        )

    ends = trial_end(user)
    if now < ends:
        return AccessContext(user=user, level=AccessLevel.TRIAL, trial_ends_at=ends)

    return AccessContext(user=user, level=AccessLevel.EXPIRED, trial_ends_at=ends)
