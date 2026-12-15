"""Time helpers — always timezone-aware UTC."""
from __future__ import annotations

from datetime import datetime, timezone


def utcnow() -> datetime:
    """Current time as a timezone-aware UTC datetime."""
    return datetime.now(tz=timezone.utc)


def as_utc(dt: datetime | None) -> datetime | None:
    """Make a datetime timezone-aware in UTC.

    Values read back from some stores (e.g. SQLite) lose their tzinfo; treat a naive
    datetime as UTC so comparisons against `utcnow()` never raise. Postgres with
    `DateTime(timezone=True)` already returns aware values, so this is a no-op there.
    """
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
