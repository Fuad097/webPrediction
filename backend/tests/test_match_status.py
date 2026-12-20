"""Status is derived from the kickoff instant, not a (missing) feed column."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from app.core.match_status import LIVE_WINDOW, derive_status
from app.models.enums import MatchStatus

NOW = datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc)


def test_future_kickoff_is_upcoming():
    assert derive_status(NOW + timedelta(hours=3), now=NOW) == MatchStatus.SCHEDULED.value


def test_recent_kickoff_is_live():
    assert derive_status(NOW - timedelta(minutes=30), now=NOW) == MatchStatus.LIVE.value
    # Exactly at kickoff counts as live (window is inclusive).
    assert derive_status(NOW, now=NOW) == MatchStatus.LIVE.value


def test_edge_of_window_is_live_then_finished():
    assert derive_status(NOW - LIVE_WINDOW, now=NOW) == MatchStatus.LIVE.value
    assert derive_status(
        NOW - LIVE_WINDOW - timedelta(minutes=1), now=NOW
    ) == MatchStatus.FINISHED.value


def test_old_kickoff_is_finished():
    assert derive_status(NOW - timedelta(hours=5), now=NOW) == MatchStatus.FINISHED.value


def test_naive_kickoff_is_treated_as_utc():
    # SQLite can hand back a naive datetime; it must not raise and must compare as UTC.
    naive = (NOW - timedelta(hours=5)).replace(tzinfo=None)
    assert derive_status(naive, now=NOW) == MatchStatus.FINISHED.value


def test_fallback_to_match_date_when_no_kickoff():
    assert derive_status(None, date(2026, 12, 18), now=NOW) == MatchStatus.FINISHED.value
    assert derive_status(None, date(2026, 12, 25), now=NOW) == MatchStatus.SCHEDULED.value
    # No kickoff and no date: default to scheduled rather than guess.
    assert derive_status(None, None, now=NOW) == MatchStatus.SCHEDULED.value
