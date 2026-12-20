"""Derive a match's lifecycle status from its kickoff time.

The real S3 predictions feed carries **no** `status` column (DATA_CONTRACT §2.1) — every
ingested match would otherwise sit at the `scheduled` default forever, so the "Live" and
"Finished" status filters never match anything. Rather than trust a (usually absent or
stale) stored status, the API derives it from the kickoff instant at response time. This
is the single source of truth the frontend filters and status badges read.

Rules (America/Toronto is the product's home zone, but the kickoff vs. "now" comparison
is an instant comparison and so timezone-independent; the zone only decides the calendar
day when a precise kickoff is missing):

    * Upcoming  — kickoff is in the future
    * Live      — kickoff is within the last ``LIVE_WINDOW`` (~a full match + stoppage)
    * Finished  — later than that

Pure and ``now``-injectable, so it is trivially unit-testable.
"""
from __future__ import annotations

from datetime import date as date_, datetime, timedelta

from app.core.time import as_utc, utcnow
from app.models.enums import MatchStatus

try:  # America/Toronto for the match-day fallback; degrade to UTC if tzdata is absent.
    from zoneinfo import ZoneInfo

    _HOME_TZ = ZoneInfo("America/Toronto")
except Exception:  # noqa: BLE001 — a missing tz db must never break ingest/serve.
    _HOME_TZ = None

# A football match plus half-time and stoppage comfortably fits in two hours; a fixture
# whose kickoff is within this window of "now" is treated as in-play.
LIVE_WINDOW = timedelta(hours=2)


def derive_status(
    kickoff_utc: datetime | None,
    match_date: date_ | None = None,
    now: datetime | None = None,
) -> str:
    """Return a :class:`MatchStatus` value derived from the kickoff instant."""
    now = now or utcnow()
    kickoff = as_utc(kickoff_utc)

    if kickoff is None:
        # No precise kickoff: fall back to the calendar match day in the home zone.
        if match_date is None:
            return MatchStatus.SCHEDULED.value
        today = now.astimezone(_HOME_TZ).date() if _HOME_TZ else now.date()
        if match_date < today:
            return MatchStatus.FINISHED.value
        # Today (time unknown) or the future — lean "upcoming" rather than guess live.
        return MatchStatus.SCHEDULED.value

    if kickoff > now:
        return MatchStatus.SCHEDULED.value
    if now - kickoff <= LIVE_WINDOW:
        return MatchStatus.LIVE.value
    return MatchStatus.FINISHED.value
