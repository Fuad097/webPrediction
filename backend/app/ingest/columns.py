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


def argmax_1x2(home: Any, draw: Any, away: Any) -> str | None:
    """Pick the 1/X/2 label with the highest probability (None if all missing)."""
    pairs = [(lbl, v) for lbl, v in (("1", home), ("X", draw), ("2", away)) if v is not None]
    return max(pairs, key=lambda kv: kv[1])[0] if pairs else None


# --- line families ------------------------------------------------------------
# Headers like `prob_over_2_5` (provisional) or `over_2_5_pct` (real S3) -> line "2.5".
# A trailing measurement suffix (`_pct` / `_prob`) is stripped before the line is read.
_LINE_SUFFIX_RE = re.compile(r"_(pct|prob|probability)$")
_LINE_RE = re.compile(r"(\d+)(?:_(\d+))?$")


def _line_label(suffix: str) -> str:
    """`'2_5'` / `'2_5_pct'` -> `'2.5'`, `'10'` -> `'10'` (used as the JSON map key)."""
    suffix = _LINE_SUFFIX_RE.sub("", suffix)
    m = _LINE_RE.search(suffix)
    if not m:
        return suffix
    whole, frac = m.group(1), m.group(2)
    return f"{whole}.{frac}" if frac is not None else whole


# over/under goals columns, either `prob_over_2_5` (provisional) or `over_2_5_pct` (real).
_OU_PREFIXES: dict[str, tuple[str, ...]] = {
    "over": ("prob_over_", "over_"),
    "under": ("prob_under_", "under_"),
}


def over_under_map(row: dict[str, Any]) -> dict[str, dict[str, float]] | None:
    """Build {"2.5": {"over": .61, "under": .39}, ...} from the over/under goals cols."""
    out: dict[str, dict[str, float]] = {}
    for key, val in row.items():
        for side, prefixes in _OU_PREFIXES.items():
            prefix = next((p for p in prefixes if key.startswith(p)), None)
            if prefix is None:
                continue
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


# --- top-N scorelines ---------------------------------------------------------
# Real S3 packs the ranked list into one `top_scores` string:
#   "1-1:13.6|1-0:11.6|0-0:9.9"  ->  [("1-1", .136), ("1-0", .116), ("0-0", .099)]
def parse_top_scores(v: Any) -> list[tuple[str, float | None]]:
    if v is None or _is_nan(v) or v == "":
        return []
    out: list[tuple[str, float | None]] = []
    for tok in str(v).split("|"):
        tok = tok.strip()
        if not tok:
            continue
        score, sep, pct = tok.rpartition(":")
        if not sep:  # a bare scoreline with no probability attached
            score, pct = tok, ""
        score = score.strip()
        if score:
            out.append((score, to_prob(pct)))
    return out


def most_likely_prob(row: dict[str, Any]) -> float | None:
    """Probability of the single most-likely scoreline.

    Prefers an explicit `most_likely_score_prob` column (provisional/sample); otherwise
    the probability of the first entry of the real `top_scores` string.
    """
    explicit = to_prob(pick(row, "most_likely_score_prob"))
    if explicit is not None:
        return explicit
    tops = parse_top_scores(pick(row, "top_scores"))
    return tops[0][1] if tops else None


# --- alternate scorelines -----------------------------------------------------
# `score_2 = "2-1"`, `score_2_prob = 0.08` (rank 2..N). Also tolerate
# `most_likely_score_2` / `score_2_score`.
_ALT_SCORE_RE = re.compile(r"^(?:most_likely_)?score_(\d+)(?:_(score|prob))?$")


def alt_scores(row: dict[str, Any]) -> list[dict[str, Any]] | None:
    # Real S3: the ranked list lives in a single `top_scores` string (ranks 2..N here;
    # rank 1 is the primary `most_likely_score`, kept separately).
    tops = parse_top_scores(pick(row, "top_scores"))
    if tops:
        out = [{"score": s, "prob": p} for s, p in tops[1:] if s]
        return out or None

    # Provisional / sample: discrete `score_2`, `score_2_prob`, ... columns.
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
        "fixture_id", "match_id", "date", "match_date", "kickoff_utc", "kickoff",
        "league", "league_name", "league_id", "country", "season",
        "home_team", "away_team", "home_team_id", "away_team_id",
        "status", "model", "home_score", "away_score",
        # score
        "pred_home_goals", "pred_away_goals", "exp_home_goals", "exp_away_goals",
        "most_likely_score", "most_likely_score_prob", "top_scores",
        # 1x2
        "prob_home_win", "prob_draw", "prob_away_win", "pred_1x2",
        "home_win_pct", "draw_pct", "away_win_pct",
        # btts
        "prob_btts_yes", "prob_btts_no", "btts_yes_pct", "btts_no_pct",
        # corners / cards / red
        "pred_corners", "pred_cards", "prob_red_card",
        "exp_total_corners", "exp_total_cards", "red_card_pct",
        # meta
        "confidence", "generated_at", "predicted_at",
    }
)

# Column-name prefixes whose values are folded into a typed JSON map (over_under /
# corners_over / cards_over) and so must not be duplicated into `extra`. Covers both the
# provisional (`prob_*`) and the real S3 (`*_pct`) spellings.
_EXTRA_SKIP_PREFIXES: tuple[str, ...] = (
    "prob_over_", "prob_under_", "prob_corners_over_", "prob_cards_over_",
    "over_", "under_", "corners_over_", "cards_over_",
)


def extra_blob(row: dict[str, Any]) -> dict[str, Any] | None:
    """Everything not mapped to a typed column or a discovered family (DATA_CONTRACT §7)."""
    extra: dict[str, Any] = {}
    for key, val in row.items():
        if key in MAPPED_KEYS:
            continue
        if key.startswith(_EXTRA_SKIP_PREFIXES):
            continue
        if _ALT_SCORE_RE.match(key):
            continue
        if val is None or _is_nan(val) or val == "":
            continue
        extra[key] = val
    return extra or None
