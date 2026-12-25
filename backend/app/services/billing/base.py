"""The billing provider interface + the normalized types that cross it.

A provider turns our intent (start a checkout, open a portal) into provider actions,
and turns a provider webhook into a `BillingEvent` carrying a `SubscriptionSnapshot` in
OUR vocabulary (our SubscriptionStatus values, our plan names). The service layer then
persists that snapshot — providers never touch the DB.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime

from app.models.user import User


@dataclass(frozen=True)
class CheckoutResult:
    url: str
    provider_session_id: str | None = None
    customer_id: str | None = None


@dataclass(frozen=True)
class PortalResult:
    url: str


@dataclass(frozen=True)
class SubscriptionSnapshot:
    """A subscription's state in our vocabulary, extracted from a provider event."""

    status: str                                  # a SubscriptionStatus value
    user_id: int | None = None                   # from event metadata when present
    customer_id: str | None = None               # provider customer id
    subscription_id: str | None = None           # provider subscription id (unique key)
    plan: str | None = None                       # monthly | quarterly | yearly
    current_period_end: datetime | None = None
    cancel_at_period_end: bool = False


@dataclass(frozen=True)
class BillingEvent:
    type: str
    snapshot: SubscriptionSnapshot | None = None


class BillingProvider(ABC):
    """Interface every billing backend implements."""

    name: str = "base"

    @abstractmethod
    def create_checkout(
        self,
        *,
        user: User,
        plan: str,
        price_id: str,
        success_url: str,
        cancel_url: str,
        customer_id: str | None = None,
    ) -> CheckoutResult:
        ...

    @abstractmethod
    def create_portal(self, *, customer_id: str, return_url: str) -> PortalResult:
        ...

    @abstractmethod
    def parse_event(self, payload: bytes, signature: str | None) -> BillingEvent | None:
        """Verify + normalize a webhook. Returns None for events we ignore.

        Raises ValueError on an invalid signature / unparseable payload.
        """
        ...

    def set_cancel_at_period_end(self, *, subscription_id: str, cancel: bool) -> None:
        """Ask the provider to stop (or keep) renewing at the end of the paid period."""
        raise NotImplementedError("This billing provider cannot change renewal")
