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


# The single market every guest is allowed to see (DATA_CONTRACT §5).
GUEST_VISIBLE_MARKETS: tuple[str, ...] = ("score",)

# All market keys the full report exposes.
ALL_MARKETS: tuple[str, ...] = (
    "score",
    "winner_1x2",
    "over_under",
    "btts",
    "corners",
    "cards",
    "red_card",
)
