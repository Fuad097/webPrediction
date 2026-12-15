"""Drift-tolerant column resolution for the prediction CSVs.

The real S3 schema is not yet locked (DATA_CONTRACT §7), so instead of hard-coding
exact column names we:
  * normalise every header (lowercase, non-alphanumerics -> underscore),
  * resolve a logical field from a list of candidate names,
  * discover column *families* (over/under lines, corner/card lines, alt scores)
    by regex so new lines never need code changes,
  * normalise probabilities to the 0..1 scale (tolerating 0..100 percentages).

Everything here is pure (no DB, no I/O) so it is trivially unit-testable.
"""
from __future__ import annotations

import re
from typing import Any, Iterable


def normalize_header(name: str) -> str:
    """`'Prob Over 2.5'` -> `'prob_over_2_5'`; collapse repeats, trim underscores."""
    s = re.sub(r"[^0-9a-zA-Z]+", "_", str(name).strip().lower())
    return re.sub(r"_+", "_", s).strip("_")


def normalize_headers(names: Iterable[str]) -> dict[str, str]:
    """Map each ORIGINAL header -> its normalised form."""
    return {orig: normalize_header(orig) for orig in names}


def pick(row: dict[str, Any], *candidates: str) -> Any:
    """First present, non-null value among candidate (already-normalised) keys."""
    for key in candidates:
        if key in row:
            val = row[key]
            if val is not None and not _is_nan(val) and val != "":
                return val
    return None


def _is_nan(v: Any) -> bool:
    return isinstance(v, float) and v != v  # NaN is the only value != itself


def to_float(v: Any) -> float | None:
    if v is None or _is_nan(v) or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def to_int(v: Any) -> int | None:
    f = to_float(v)
    return int(round(f)) if f is not None else None


def to_prob(v: Any) -> float | None:
    """Normalise a probability to 0..1, tolerating 0..100 percentages.

    A value in (1, 100] is treated as a percentage and divided by 100. Values are
    then clamped into [0, 1] to absorb minor rounding in the source.
    """
    f = to_float(v)
    if f is None:
        return None
    if 1.0 < f <= 100.0:
        f = f / 100.0
    return max(0.0, min(1.0, f))


def normalize_model(v: Any) -> str:
    """Map a source model label to our canonical 'math' | 'ml' (DATA_CONTRACT §1)."""
    s = normalize_header(v) if v is not None else ""
    if any(tok in s for tok in ("ml", "lightgbm", "gbm", "boost", "lgbm")):
        return "ml"
    if any(tok in s for tok in ("math", "poisson", "dixon", "coles", "elo", "stat")):
        return "math"
    return (s or "math")[:8]


# --- line families ------------------------------------------------------------
# Headers like `prob_over_2_5` / `prob_under_2_5` -> line "2.5".
_LINE_RE = re.compile(r"(\d+)(?:_(\d+))?$")


def _line_label(suffix: str) -> str:
    """`'2_5'` -> `'2.5'`, `'10'` -> `'10'` (used as the JSON map key)."""
    m = _LINE_RE.search(suffix)
    if not m:
        return suffix
    whole, frac = m.group(1), m.group(2)
    return f"{whole}.{frac}" if frac is not None else whole


def over_under_map(row: dict[str, Any]) -> dict[str, dict[str, float]] | None:
    """Build {"2.5": {"over": .61, "under": .39}, ...} from prob_over/under_* cols."""
    out: dict[str, dict[str, float]] = {}
    for key, val in row.items():
        for side, prefix in (("over", "prob_over_"), ("under", "prob_under_")):
            if key.startswith(prefix):
                p = to_prob(val)
                if p is not None:
                    out.setdefault(_line_label(key[len(prefix):]), {})[side] = p
    return out or None


def over_line_map(row: dict[str, Any], *prefixes: str) -> dict[str, float] | None:
    """Build {"8.5": 0.62, ...} for a single-sided 'over' family (corners/cards)."""
    out: dict[str, float] = {}
    for key, val in row.items():
        for prefix in prefixes:
            if key.startswith(prefix):
                p = to_prob(val)
                if p is not None:
                    out[_line_label(key[len(prefix):])] = p
    return out or None


# --- alternate scorelines -----------------------------------------------------
# `score_2 = "2-1"`, `score_2_prob = 0.08` (rank 2..N). Also tolerate
# `most_likely_score_2` / `score_2_score`.
_ALT_SCORE_RE = re.compile(r"^(?:most_likely_)?score_(\d+)(?:_(score|prob))?$")


def alt_scores(row: dict[str, Any]) -> list[dict[str, Any]] | None:
    ranks: dict[int, dict[str, Any]] = {}
    for key, val in row.items():
        m = _ALT_SCORE_RE.match(key)
        if not m:
            continue
        rank = int(m.group(1))
        field = m.group(2)
        if rank <= 1:  # rank 1 is the primary most_likely_score, kept separately
            continue
        slot = ranks.setdefault(rank, {})
        if field == "prob":
            p = to_prob(val)
            if p is not None:
                slot["prob"] = p
        else:  # "score" or bare `score_2`
            if val not in (None, "") and not _is_nan(val):
                slot["score"] = str(val)
    out = [
        {"score": ranks[r].get("score"), "prob": ranks[r].get("prob")}
        for r in sorted(ranks)
        if ranks[r].get("score") is not None
    ]
    return out or None


# Headers that map to a typed Prediction column — everything else lands in `extra`.
MAPPED_KEYS: frozenset[str] = frozenset(
    {
        # identity (consumed into Match, not Prediction.extra)
        "fixture_id", "date", "match_date", "kickoff_utc", "kickoff",
        "league", "league_id", "country", "season",
        "home_team", "away_team", "home_team_id", "away_team_id",
        "status", "model", "home_score", "away_score",
        # score
        "pred_home_goals", "pred_away_goals",
        "most_likely_score", "most_likely_score_prob",
        # 1x2
        "prob_home_win", "prob_draw", "prob_away_win", "pred_1x2",
        # btts
        "prob_btts_yes", "prob_btts_no",
        # corners / cards / red
        "pred_corners", "pred_cards", "prob_red_card",
        # meta
        "confidence", "generated_at",
    }
)


def extra_blob(row: dict[str, Any]) -> dict[str, Any] | None:
    """Everything not mapped to a typed column or a discovered family (DATA_CONTRACT §7)."""
    extra: dict[str, Any] = {}
    for key, val in row.items():
        if key in MAPPED_KEYS:
            continue
        if key.startswith(("prob_over_", "prob_under_", "prob_corners_over_",
                           "prob_cards_over_")):
            continue
        if _ALT_SCORE_RE.match(key):
            continue
        if val is None or _is_nan(val) or val == "":
            continue
        extra[key] = val
    return extra or None
