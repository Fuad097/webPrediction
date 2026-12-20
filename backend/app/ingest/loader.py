"""Parse prediction rows and upsert them into Postgres (idempotently).

Upserts use the natural keys from DATA_CONTRACT §6 — `fixture_id` for matches and
`(match_id, model)` for predictions — via a get-or-create+update pattern rather than
a dialect-specific ON CONFLICT, so the exact same code runs on Postgres (app/prod)
and SQLite (tests). Re-running a day is therefore safe and converges to the same state.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date as date_, datetime, timezone
from typing import Any

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ingest import columns as C
from app.models.enums import MatchStatus
from app.models.match import Match
from app.models.prediction import Prediction
from app.models.track_record import TrackRecord

log = logging.getLogger("ingest.loader")


@dataclass
class IngestResult:
    matches_created: int = 0
    matches_updated: int = 0
    predictions_created: int = 0
    predictions_updated: int = 0
    track_record_rows: int = 0
    skipped_rows: int = 0
    warnings: list[str] = field(default_factory=list)

    def summary(self) -> str:
        return (
            f"matches +{self.matches_created}/~{self.matches_updated}, "
            f"predictions +{self.predictions_created}/~{self.predictions_updated}, "
            f"track_record={self.track_record_rows}, skipped={self.skipped_rows}"
        )


# --- value parsing ------------------------------------------------------------
def _parse_date(v: Any) -> date_ | None:
    if v is None or (isinstance(v, float) and v != v) or v == "":
        return None
    ts = pd.to_datetime(v, utc=False, errors="coerce")
    return None if pd.isna(ts) else ts.date()


def _parse_dt(v: Any) -> datetime | None:
    if v is None or (isinstance(v, float) and v != v) or v == "":
        return None
    ts = pd.to_datetime(v, utc=True, errors="coerce")
    if pd.isna(ts):
        return None
    dt = ts.to_pydatetime()
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _norm_row(raw: dict[str, Any], header_map: dict[str, str]) -> dict[str, Any]:
    """Re-key a raw CSV row by normalised header names."""
    return {header_map[orig]: val for orig, val in raw.items()}


def _match_fields(row: dict[str, Any]) -> dict[str, Any] | None:
    # `match_id` is the real S3 natural key (a slug); `fixture_id` is the provisional one.
    fixture_id = C.pick(row, "fixture_id", "match_id")
    if fixture_id is None:
        return None
    match_date = _parse_date(C.pick(row, "match_date", "date"))
    if match_date is None:
        return None
    # The real feed has no display league name — fall back to the league id.
    league = C.pick(row, "league", "league_name") or C.pick(row, "league_id")
    return {
        "fixture_id": str(fixture_id),
        "league": str(league or "Unknown"),
        "league_id": _opt_str(C.pick(row, "league_id")),
        "country": _opt_str(C.pick(row, "country")),
        "season": _opt_str(C.pick(row, "season")),
        "home_team": str(C.pick(row, "home_team") or "Home"),
        "away_team": str(C.pick(row, "away_team") or "Away"),
        "home_team_id": _opt_str(C.pick(row, "home_team_id")),
        "away_team_id": _opt_str(C.pick(row, "away_team_id")),
        "match_date": match_date,
        # Real feed carries the kickoff inside `match_date` (a full tz-aware datetime).
        "kickoff_utc": _parse_dt(C.pick(row, "kickoff_utc", "kickoff", "match_date")),
        "status": _norm_status(C.pick(row, "status")),
        "home_score": C.to_int(C.pick(row, "home_score")),
        "away_score": C.to_int(C.pick(row, "away_score")),
    }


def _opt_str(v: Any) -> str | None:
    return None if v is None else str(v)


def _norm_status(v: Any) -> str:
    s = C.normalize_header(v) if v is not None else ""
    valid = {m.value for m in MatchStatus}
    return s if s in valid else MatchStatus.SCHEDULED.value


def _prediction_fields(row: dict[str, Any]) -> dict[str, Any]:
    fields = {
        "model": C.normalize_model(C.pick(row, "model")),
        "most_likely_score": _opt_str(C.pick(row, "most_likely_score")),
        "most_likely_score_prob": C.most_likely_prob(row),
        "pred_home_goals": C.to_float(C.pick(row, "pred_home_goals", "exp_home_goals")),
        "pred_away_goals": C.to_float(C.pick(row, "pred_away_goals", "exp_away_goals")),
        "alt_scores": C.alt_scores(row),
        "prob_home_win": C.to_prob(C.pick(row, "prob_home_win", "home_win_pct")),
        "prob_draw": C.to_prob(C.pick(row, "prob_draw", "draw_pct")),
        "prob_away_win": C.to_prob(C.pick(row, "prob_away_win", "away_win_pct")),
        "pred_1x2": _opt_str(C.pick(row, "pred_1x2")),
        "over_under": C.over_under_map(row),
        "prob_btts_yes": C.to_prob(C.pick(row, "prob_btts_yes", "btts_yes_pct")),
        "prob_btts_no": C.to_prob(C.pick(row, "prob_btts_no", "btts_no_pct")),
        "pred_corners": C.to_float(C.pick(row, "pred_corners", "exp_total_corners")),
        "corners_over": C.over_line_map(row, "prob_corners_over_", "corners_over_"),
        "pred_cards": C.to_float(C.pick(row, "pred_cards", "exp_total_cards")),
        "cards_over": C.over_line_map(row, "prob_cards_over_", "cards_over_"),
        "prob_red_card": C.to_prob(C.pick(row, "prob_red_card", "red_card_pct")),
        "confidence": C.to_float(C.pick(row, "confidence")),
        "generated_at": _parse_dt(C.pick(row, "generated_at", "predicted_at")),
        "extra": C.extra_blob(row),
    }
    # The real feed emits only `btts_yes_pct` and no 1X2 argmax label — derive the
    # complement and the pick so the typed columns are populated either way.
    if fields["prob_btts_no"] is None and fields["prob_btts_yes"] is not None:
        fields["prob_btts_no"] = round(1.0 - fields["prob_btts_yes"], 6)
    if fields["pred_1x2"] is None:
        fields["pred_1x2"] = C.argmax_1x2(
            fields["prob_home_win"], fields["prob_draw"], fields["prob_away_win"]
        )
    return fields


# --- upsert -------------------------------------------------------------------
def upsert_predictions(session: Session, df: pd.DataFrame) -> IngestResult:
    """Idempotently load a predictions DataFrame into matches + predictions."""
    result = IngestResult()
    header_map = C.normalize_headers(df.columns)

    # Cache matches touched this run so multiple model-rows for one fixture share it.
    seen: dict[str, Match] = {}

    for raw in df.to_dict(orient="records"):
        row = _norm_row(raw, header_map)
        mf = _match_fields(row)
        if mf is None:
            result.skipped_rows += 1
            continue

        fixture_id = mf["fixture_id"]
        match = seen.get(fixture_id)
        if match is None:
            match = session.scalar(
                select(Match).where(Match.fixture_id == fixture_id)
            )
            if match is None:
                match = Match(**mf)
                session.add(match)
                result.matches_created += 1
            else:
                _apply(match, mf, skip={"fixture_id"})
                result.matches_updated += 1
            session.flush()  # assign match.id for the FK
            seen[fixture_id] = match

        pf = _prediction_fields(row)
        model = pf["model"]
        pred = session.scalar(
            select(Prediction).where(
                Prediction.match_id == match.id, Prediction.model == model
            )
        )
        if pred is None:
            pred = Prediction(match_id=match.id, **pf)
            session.add(pred)
            result.predictions_created += 1
        else:
            _apply(pred, pf, skip={"model"})
            result.predictions_updated += 1

    session.commit()
    return result


def _apply(obj: Any, fields: dict[str, Any], skip: set[str]) -> None:
    for key, val in fields.items():
        if key not in skip:
            setattr(obj, key, val)


# --- track record -------------------------------------------------------------
def refresh_track_record(session: Session, df: pd.DataFrame) -> int:
    """Aggregate graded predictions into per-(model, market) accuracy rows.

    Tolerates both the LONG shape (one row per fixture×model×market with a `correct`
    flag) and the WIDE shape (one row per fixture×model with `<market>_correct`
    columns) — see DATA_CONTRACT §4. Fully replaces the table each run (idempotent).
    """
    header_map = C.normalize_headers(df.columns)
    rows = [_norm_row(r, header_map) for r in df.to_dict(orient="records")]

    # (model, market) -> [graded_count, correct_count]
    agg: dict[tuple[str, str], list[int]] = {}

    # fixture_id -> (home_goals, away_goals): the real `track_record.csv` carries the final
    # score (DATA_CONTRACT §3), the only place it exists — `predictions.csv` has none. We
    # fold it back onto the matching `Match` so Finished fixtures can show the real result.
    final_scores: dict[str, tuple[int, int]] = {}

    def bump(model: str, market: str, correct: Any) -> None:
        c = C.to_int(correct)
        if c is None:
            return
        slot = agg.setdefault((model, market), [0, 0])
        slot[0] += 1
        slot[1] += 1 if c else 0

    for row in rows:
        model = C.normalize_model(C.pick(row, "model"))

        mid = C.pick(row, "match_id", "fixture_id")
        hg = C.to_int(C.pick(row, "home_goals", "home_score"))
        ag = C.to_int(C.pick(row, "away_goals", "away_score"))
        if mid is not None and hg is not None and ag is not None:
            final_scores[str(mid)] = (hg, ag)  # both model rows agree; last wins harmlessly

        if "market" in row and row.get("correct") is not None:
            # LONG shape
            bump(model, C.normalize_header(C.pick(row, "market") or "unknown"),
                 row.get("correct"))
        else:
            # WIDE shape (real S3): each `<market>_correct` / `<market>_hit` column is a
            # per-market verdict (e.g. `outcome_correct`, `over_2_5_correct`,
            # `score_top1_hit`). Ungraded cells are NaN and are skipped by `bump`.
            for key, val in row.items():
                for suffix in ("_correct", "_hit"):
                    if key.endswith(suffix):
                        bump(model, key[: -len(suffix)], val)
                        break

    # Replace the table contents (small; a handful of models × markets).
    session.query(TrackRecord).delete()
    for (model, market), (graded, correct) in sorted(agg.items()):
        session.add(
            TrackRecord(
                model=model,
                market=market,
                graded_count=graded,
                correct_count=correct,
                accuracy=(correct / graded) if graded else None,
            )
        )

    # Backfill real final scores onto matches we hold (graded rows for past weeks whose
    # fixtures aren't in the current predictions set simply match nothing — a no-op).
    scored = _apply_final_scores(session, final_scores)
    if scored:
        log.info("applied final scores to %d matches from track_record", scored)

    session.commit()
    return len(agg)


def _apply_final_scores(
    session: Session, final_scores: dict[str, tuple[int, int]]
) -> int:
    """Set `home_score`/`away_score` on matches named in the graded feed. Returns #updated."""
    if not final_scores:
        return 0
    matches = session.scalars(
        select(Match).where(Match.fixture_id.in_(final_scores.keys()))
    )
    updated = 0
    for match in matches:
        match.home_score, match.away_score = final_scores[match.fixture_id]
        updated += 1
    return updated
