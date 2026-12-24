"""Shared enum values, stored as plain strings in the DB.

Kept as `str` subclasses so they serialise cleanly in Pydantic/JSON and remain
portable across Postgres and SQLite (no native ENUM type to migrate).
"""
from __future__ import annotations

from enum import Enum


class ModelKind(str, Enum):
    """Which model produced a prediction row (see DATA_CONTRACT §1)."""

    MATH = "math"   # Poisson / Dixon-Coles / Elo
    ML = "ml"       # LightGBM


class MatchStatus(str, Enum):
    SCHEDULED = "scheduled"
    LIVE = "live"
    FINISHED = "finished"
    UNKNOWN = "unknown"


class UserRole(str, Enum):
    USER = "user"
    ADMIN = "admin"


class PlanInterval(str, Enum):
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    YEARLY = "yearly"


class SubscriptionStatus(str, Enum):
    """Mirrors the states we care about; sourced from billing webhooks."""

    ACTIVE = "active"
    TRIALING = "trialing"
    PAST_DUE = "past_due"
    CANCELED = "canceled"
    INCOMPLETE = "incomplete"


# All market keys the full (Pro) report exposes, in display order.
ALL_MARKETS: tuple[str, ...] = (
    "score",
    "winner_1x2",
    "over_under",
    "btts",
    "corners",
    "cards",
    "red_card",
)

# Markets by access tier (PreSport access table; DATA_CONTRACT §5). Cumulative:
# each tier sees its own markets plus every lower tier's. Enforced server-side only.
#   guest -> 1X2 only
#   free  -> + BTTS, Over/Under 2.5      (a registered, non-Pro account)
#   pro   -> everything (exact score, corners, cards, red card, alt scores, confidence)
GUEST_MARKETS: tuple[str, ...] = ("winner_1x2",)
FREE_MARKETS: tuple[str, ...] = GUEST_MARKETS + ("btts", "over_under")
PRO_MARKETS: tuple[str, ...] = ALL_MARKETS

_TIER_MARKETS: dict[str, tuple[str, ...]] = {
    "guest": GUEST_MARKETS,
    "free": FREE_MARKETS,
    "pro": PRO_MARKETS,
}


def markets_for_tier(tier: str) -> frozenset[str]:
    """Markets a tier may see; an unknown tier falls back to guest (safest)."""
    return frozenset(_TIER_MARKETS.get(tier, GUEST_MARKETS))
