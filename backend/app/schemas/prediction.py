"""Prediction / match / track-record response schemas.

Access trimming (PreSport access table, DATA_CONTRACT §5) is enforced HERE, on the
way out: `PredictionOut.from_model(pred, tier=...)` fills only the markets that tier
may see and leaves the rest as None, so closed data never reaches the browser. It
sets `locked=True` plus `visible_markets`/`locked_markets` so the frontend can render
a clean upsell. The server never trusts the client to hide anything.

Tiers (cumulative): guest -> 1X2; free -> + BTTS, Over/Under 2.5; pro -> everything.
"""
from __future__ import annotations

from datetime import date as date_, datetime
from typing import Any

from pydantic import BaseModel

from app.core.match_status import derive_status
from app.models.enums import MatchStatus
from app.models.enums import ALL_MARKETS, markets_for_tier
from app.models.prediction import Prediction
from app.models.match import Match

# Which prediction fields belong to each market key. A field is sent only when its
# market is in the caller's tier; otherwise it stays None (never serialised with a
# value). `confidence` and the model-reasoning meta are Pro-only (tied to "score").
_MARKET_FIELDS: dict[str, tuple[str, ...]] = {
    "winner_1x2": ("prob_home_win", "prob_draw", "prob_away_win", "pred_1x2"),
    "btts": ("prob_btts_yes", "prob_btts_no"),
    "over_under": ("over_under",),
    "score": (
        "most_likely_score", "most_likely_score_prob",
        "pred_home_goals", "pred_away_goals", "alt_scores",
    ),
    "corners": ("pred_corners", "corners_over"),
    "cards": ("pred_cards", "cards_over"),
    "red_card": ("prob_red_card",),
}


class PredictionOut(BaseModel):
    model: str                       # "math" | "ml"

    # ---- score market (always present; guest-visible) ----
    most_likely_score: str | None = None
    most_likely_score_prob: float | None = None
    pred_home_goals: float | None = None
    pred_away_goals: float | None = None

    # ---- gated markets (None when locked) ----
    alt_scores: list[dict[str, Any]] | None = None
    prob_home_win: float | None = None
    prob_draw: float | None = None
    prob_away_win: float | None = None
    pred_1x2: str | None = None
    over_under: dict[str, Any] | None = None
    prob_btts_yes: float | None = None
    prob_btts_no: float | None = None
    pred_corners: float | None = None
    corners_over: dict[str, Any] | None = None
    pred_cards: float | None = None
    cards_over: dict[str, Any] | None = None
    prob_red_card: float | None = None
    confidence: float | None = None

    # ---- access metadata (for the UI) ----
    locked: bool = False             # True => gated markets withheld
    visible_markets: list[str] = []
    locked_markets: list[str] = []

    @classmethod
    def from_model(cls, pred: Prediction, *, tier: str) -> "PredictionOut":
        allowed = markets_for_tier(tier)
        data: dict[str, Any] = {"model": pred.model}
        for market, fields in _MARKET_FIELDS.items():
            if market in allowed:
                for field in fields:
                    data[field] = getattr(pred, field)
        # confidence + model-reasoning meta ride with the Pro-only "score" bundle.
        if tier == "pro":
            data["confidence"] = pred.confidence
        locked_markets = [m for m in ALL_MARKETS if m not in allowed]
        return cls(
            **data,
            locked=bool(locked_markets),
            visible_markets=[m for m in ALL_MARKETS if m in allowed],
            locked_markets=locked_markets,
        )


def _api_fixture_id(match: Match) -> str | None:
    """Upstream API-Football fixture id (kept in a prediction's `extra`), as a string."""
    for p in match.predictions:
        raw = (p.extra or {}).get("api_fixture_id")
        if raw in (None, ""):
            continue
        try:
            return str(int(float(raw)))
        except (TypeError, ValueError):
            return str(raw)
    return None


class MatchOut(BaseModel):
    id: int
    fixture_id: str
    api_fixture_id: str | None = None
    league: str
    country: str | None = None
    season: str | None = None
    home_team: str
    away_team: str
    match_date: date_
    kickoff_utc: datetime | None = None
    # Derived from kickoff at response time (DATA_CONTRACT §2.1: the feed has no status
    # column). This is the single source of truth for the frontend filter + status badge.
    status: str
    home_score: int | None = None
    away_score: int | None = None
    predictions: list[PredictionOut] = []

    @classmethod
    def from_model(cls, match: Match, *, tier: str) -> "MatchOut":
        status = derive_status(match.kickoff_utc, match.match_date)
        home, away = _real_score(match, status)
        return cls(
            id=match.id,
            fixture_id=match.fixture_id,
            api_fixture_id=_api_fixture_id(match),
            league=match.league,
            country=match.country,
            season=match.season,
            home_team=match.home_team,
            away_team=match.away_team,
            match_date=match.match_date,
            kickoff_utc=match.kickoff_utc,
            status=status,
            home_score=home,
            away_score=away,
            predictions=[
                PredictionOut.from_model(p, tier=tier)
                for p in sorted(match.predictions, key=lambda p: p.model)
            ],
        )


def _real_score(match: Match, status: str) -> tuple[int | None, int | None]:
    """The bot's own score, sent only as a whole pair and only once the match has kicked
    off. A match that has not started never carries a score, whatever the feed holds."""
    h, a = match.home_score, match.away_score
    if status == MatchStatus.SCHEDULED.value or h is None or a is None or h < 0 or a < 0:
        return None, None
    return h, a


class PredictionsResponse(BaseModel):
    """Envelope for the list endpoint — carries the caller's access level."""

    date: date_ | None = None
    access_level: str
    is_full_access: bool
    count: int
    matches: list[MatchOut]


class TrackRecordOut(BaseModel):
    model: str
    market: str
    graded_count: int
    correct_count: int
    accuracy: float | None = None
    window_start: datetime | None = None
    window_end: datetime | None = None

    @classmethod
    def from_model(cls, tr) -> "TrackRecordOut":
        return cls(
            model=tr.model,
            market=tr.market,
            graded_count=tr.graded_count,
            correct_count=tr.correct_count,
            accuracy=tr.accuracy,
            window_start=tr.window_start,
            window_end=tr.window_end,
        )
