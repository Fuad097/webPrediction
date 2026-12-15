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
