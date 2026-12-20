"""Phase 3 — ingest parsing and idempotency.

Uses an in-memory SQLite DB (tables via Base.metadata) so the DB-agnostic upsert in
app.ingest.loader is exercised exactly as it runs on Postgres.
"""
from __future__ import annotations

import pandas as pd
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.db import Base
import app.models  # noqa: F401  (populate metadata)
from app.ingest import columns as C
from app.ingest.loader import refresh_track_record, upsert_predictions
from app.models.match import Match
from app.models.prediction import Prediction
from app.models.track_record import TrackRecord


@pytest.fixture()
def session() -> Session:
    engine = create_engine("sqlite://", future=True)
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        yield s


# --- pure column helpers ------------------------------------------------------
def test_normalize_header():
    assert C.normalize_header("Prob Over 2.5") == "prob_over_2_5"
    assert C.normalize_header("  fixture-ID ") == "fixture_id"


def test_to_prob_handles_percentages_and_clamps():
    assert C.to_prob(0.42) == 0.42
    assert C.to_prob(42) == 0.42          # percentage -> fraction
    assert C.to_prob(150) == 1.0          # clamp
    assert C.to_prob("") is None


def test_normalize_model():
    assert C.normalize_model("model_math") == "math"
    assert C.normalize_model("LightGBM") == "ml"
    assert C.normalize_model("Poisson") == "math"


def test_over_under_map():
    row = {"prob_over_2_5": 0.6, "prob_under_2_5": 0.4, "prob_over_1_5": 0.8}
    assert C.over_under_map(row) == {
        "2.5": {"over": 0.6, "under": 0.4},
        "1.5": {"over": 0.8},
    }


def test_over_under_map_real_pct_form():
    # Real S3 spelling: `over_2_5_pct` (percentages), no `prob_` prefix.
    row = {"over_2_5_pct": 60.0, "under_2_5_pct": 40.0, "over_0_5_pct": 90.0}
    assert C.over_under_map(row) == {
        "2.5": {"over": 0.6, "under": 0.4},
        "0.5": {"over": 0.9},
    }


def test_over_line_map_real_corners_form():
    row = {"corners_over_7_5_pct": 58.5, "corners_over_8_5_pct": 45.0,
           "corners_under_7_5_pct": 41.5, "home_corners_over_3_5_pct": 58.0}
    # Only the top-level `corners_over_*` family is folded in (not home_/under_).
    assert C.over_line_map(row, "prob_corners_over_", "corners_over_") == {
        "7.5": 0.585, "8.5": 0.45,
    }


def test_parse_top_scores_and_most_likely():
    row = {"top_scores": "1-1:13.6|1-0:11.6|0-0:9.9"}
    assert C.most_likely_prob(row) == pytest.approx(0.136)
    assert C.alt_scores(row) == [
        {"score": "1-0", "prob": pytest.approx(0.116)},
        {"score": "0-0", "prob": pytest.approx(0.099)},
    ]


def test_argmax_1x2():
    assert C.argmax_1x2(0.43, 0.29, 0.28) == "1"
    assert C.argmax_1x2(0.2, 0.5, 0.3) == "X"
    assert C.argmax_1x2(None, None, None) is None


def test_extra_blob_keeps_unmapped_only():
    row = {"fixture_id": 1, "prob_over_2_5": 0.6, "mystery_col": 7, "model": "math"}
    assert C.extra_blob(row) == {"mystery_col": 7}


# --- upsert -------------------------------------------------------------------
def _df():
    return pd.DataFrame(
        [
            {
                "fixture_id": 1, "date": "2026-12-15", "league": "PL",
                "home_team": "A", "away_team": "B", "model": "math",
                "most_likely_score": "1-1", "prob_home_win": 40,  # percentage form
                "prob_over_2_5": 0.5, "prob_under_2_5": 0.5, "mystery": 9,
            },
            {
                "fixture_id": 1, "date": "2026-12-15", "league": "PL",
                "home_team": "A", "away_team": "B", "model": "ml",
                "most_likely_score": "2-1", "prob_home_win": 0.55,
            },
        ]
    )


def test_upsert_creates_then_updates(session: Session):
    r1 = upsert_predictions(session, _df())
    assert (r1.matches_created, r1.predictions_created) == (1, 2)

    match = session.scalar(select(Match).where(Match.fixture_id == "1"))
    assert match is not None and len(match.predictions) == 2
    math_pred = session.scalar(
        select(Prediction).where(Prediction.match_id == match.id, Prediction.model == "math")
    )
    assert math_pred.prob_home_win == 0.40          # 40 -> 0.40
    assert math_pred.over_under == {"2.5": {"over": 0.5, "under": 0.5}}
    assert math_pred.extra == {"mystery": 9}

    # Re-run: no new rows, existing updated (idempotent).
    r2 = upsert_predictions(session, _df())
    assert (r2.matches_created, r2.predictions_created) == (0, 0)
    assert (r2.matches_updated, r2.predictions_updated) == (1, 2)
    assert len(session.scalars(select(Prediction)).all()) == 2
    assert len(session.scalars(select(Match)).all()) == 1


def _real_df():
    """A row shaped like the real S3 `predictions.csv` (slug key, `*_pct`, `top_scores`)."""
    return pd.DataFrame(
        [
            {
                "match_id": "isr_premier_league:2026-12-18:katamon:petah-tikva",
                "league_id": "isr_premier_league", "season": "2026-27",
                "match_date": "2026-12-18 12:00:00+00:00",
                "home_team": "Katamon", "away_team": "Petah Tikva",
                "api_fixture_id": 1555577, "model": "math", "marker": "X",
                "predicted_at": "2026-12-17T23:28:18+00:00",
                "home_win_pct": 43.17, "draw_pct": 28.80, "away_win_pct": 28.03,
                "exp_home_goals": 1.36, "exp_away_goals": 1.04,
                "most_likely_score": "1-1", "top_scores": "1-1:13.6|1-0:11.6|0-0:9.9",
                "over_2_5_pct": 42.96, "under_2_5_pct": 57.04,
                "btts_yes_pct": 48.81, "exp_total_corners": 8.36,
                "corners_over_8_5_pct": 45.45, "exp_total_cards": 4.26,
                "cards_over_3_5_pct": 58.87, "red_card_pct": 25.85,
                "dc_1x_pct": 71.97,  # unmapped -> extra
            }
        ]
    )


def test_upsert_real_schema_shape(session: Session):
    r = upsert_predictions(session, _real_df())
    assert (r.matches_created, r.predictions_created) == (1, 1)

    match = session.scalar(
        select(Match).where(
            Match.fixture_id == "isr_premier_league:2026-12-18:katamon:petah-tikva"
        )
    )
    assert match is not None
    assert match.league == "isr_premier_league"      # falls back to league_id
    assert match.league_id == "isr_premier_league"
    assert match.match_date.isoformat() == "2026-12-18"
    assert match.kickoff_utc is not None             # kickoff taken from match_date

    pred = match.predictions[0]
    assert pred.model == "math"
    assert pred.prob_home_win == pytest.approx(0.4317)   # pct -> fraction
    assert pred.pred_1x2 == "1"                          # derived argmax
    assert pred.most_likely_score == "1-1"
    assert pred.most_likely_score_prob == pytest.approx(0.136)  # from top_scores
    assert pred.pred_home_goals == pytest.approx(1.36)   # from exp_home_goals
    assert pred.over_under == {"2.5": {"over": pytest.approx(0.4296),
                                       "under": pytest.approx(0.5704)}}
    assert pred.prob_btts_yes == pytest.approx(0.4881)
    assert pred.prob_btts_no == pytest.approx(1 - 0.4881)  # derived complement
    assert pred.corners_over == {"8.5": pytest.approx(0.4545)}
    assert pred.cards_over == {"3.5": pytest.approx(0.5887)}
    assert pred.prob_red_card == pytest.approx(0.2585)
    assert "dc_1x_pct" in pred.extra and "over_2_5_pct" not in pred.extra


def test_refresh_track_record_real_wide_hit_and_correct(session: Session):
    graded = pd.DataFrame(
        [
            {"match_id": "a", "model": "math", "outcome_correct": True,
             "over_2_5_correct": False, "score_top1_hit": True},
            {"match_id": "b", "model": "math", "outcome_correct": True,
             "over_2_5_correct": True, "score_top1_hit": None},  # ungraded hit -> skipped
        ]
    )
    refresh_track_record(session, graded)
    outcome = session.scalar(
        select(TrackRecord).where(TrackRecord.model == "math", TrackRecord.market == "outcome")
    )
    assert (outcome.graded_count, outcome.correct_count) == (2, 2)
    top1 = session.scalar(
        select(TrackRecord).where(TrackRecord.model == "math", TrackRecord.market == "score_top1")
    )
    assert (top1.graded_count, top1.correct_count) == (1, 1)  # the None row was skipped


def test_refresh_track_record_long_shape(session: Session):
    graded = pd.DataFrame(
        [
            {"fixture_id": 1, "model": "math", "market": "1x2", "correct": 1},
            {"fixture_id": 2, "model": "math", "market": "1x2", "correct": 0},
            {"fixture_id": 3, "model": "ml", "market": "btts", "correct": 1},
        ]
    )
    n = refresh_track_record(session, graded)
    assert n == 2
    math_1x2 = session.scalar(
        select(TrackRecord).where(TrackRecord.model == "math", TrackRecord.market == "1x2")
    )
    assert math_1x2.graded_count == 2 and math_1x2.correct_count == 1
    assert math_1x2.accuracy == 0.5


def test_refresh_track_record_wide_shape(session: Session):
    graded = pd.DataFrame(
        [
            {"fixture_id": 1, "model": "ml", "1x2_correct": 1, "btts_correct": 0},
            {"fixture_id": 2, "model": "ml", "1x2_correct": 1, "btts_correct": 1},
        ]
    )
    refresh_track_record(session, graded)
    ml_1x2 = session.scalar(
        select(TrackRecord).where(TrackRecord.model == "ml", TrackRecord.market == "1x2")
    )
    assert ml_1x2.correct_count == 2 and ml_1x2.graded_count == 2


def test_refresh_track_record_backfills_final_scores(session: Session):
    # Ingest a match from the predictions feed (no score — the real feed carries none).
    upsert_predictions(session, _real_df())
    slug = "isr_premier_league:2026-12-18:katamon:petah-tikva"
    match = session.scalar(select(Match).where(Match.fixture_id == slug))
    assert match.home_score is None and match.away_score is None

    # The graded feed (real wide shape) carries the final score for the same match_id,
    # one row per model — both agree. It must be folded back onto the Match.
    graded = pd.DataFrame(
        [
            {"match_id": slug, "model": "math", "home_goals": 2, "away_goals": 1,
             "result": "H", "outcome_correct": True},
            {"match_id": slug, "model": "ml", "home_goals": 2, "away_goals": 1,
             "result": "H", "outcome_correct": False},
            # A graded row for a fixture we don't hold must be ignored (no error).
            {"match_id": "some:other:fixture", "model": "math", "home_goals": 0,
             "away_goals": 0, "result": "D", "outcome_correct": True},
        ]
    )
    refresh_track_record(session, graded)

    session.refresh(match)
    assert (match.home_score, match.away_score) == (2, 1)
    assert session.scalar(select(Match).where(Match.fixture_id == "some:other:fixture")) is None
