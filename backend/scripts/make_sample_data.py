"""Generate sample prediction + graded CSVs for local dev / tests.

The real files come from S3 (DATA_CONTRACT §1). Until a real sample is available this
script produces plausibly-shaped **SAMPLE / DUMMY** data matching the PROVISIONAL
contract so the ingest pipeline, API and frontend can be exercised end to end. It is for
local viewing only — nothing here is a real prediction. Output lands in `data/` with a
`sample_` prefix (the only CSVs git tracks — see .gitignore).

What it produces (all on *today's* match day, so the default scores page looks full):
  * ~60 fixtures across 10 leagues with realistic team names,
  * kickoffs spread across the day and a realistic mix of statuses
    (Finished / Live / Upcoming) so every FilterRail status tab is populated,
  * full prediction markets for BOTH models (math + ml): 1X2, most-likely score and
    alternates, over/under, BTTS, corners and cards,
  * final (or running) scores on Finished / Live fixtures,
  * a few hundred graded rows per model×market so the track-record tiles show real,
    believable accuracy percentages.

    python backend/scripts/make_sample_data.py
"""
from __future__ import annotations

import csv
import math
import os
import random
from datetime import date, datetime, timedelta, timezone

random.seed(42)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA_DIR = os.path.join(ROOT, "data")

# (display name, league_id, country, [teams]). Even team counts -> clean pairings.
LEAGUES: list[tuple[str, str, str, list[str]]] = [
    ("Premier League", "GB-PL", "England", [
        "Arsenal", "Aston Villa", "Brighton", "Chelsea", "Crystal Palace", "Everton",
        "Liverpool", "Man City", "Man United", "Newcastle", "Tottenham", "West Ham",
        "Wolves", "Brentford",
    ]),
    ("La Liga", "ES-LL", "Spain", [
        "Real Madrid", "Barcelona", "Atletico Madrid", "Sevilla", "Valencia",
        "Real Betis", "Villarreal", "Athletic Bilbao", "Real Sociedad", "Girona",
        "Osasuna", "Celta Vigo", "Getafe", "Rayo Vallecano",
    ]),
    ("Serie A", "IT-SA", "Italy", [
        "Inter", "AC Milan", "Juventus", "Napoli", "Roma", "Lazio", "Atalanta",
        "Fiorentina", "Bologna", "Torino", "Udinese", "Genoa", "Monza", "Sassuolo",
    ]),
    ("Bundesliga", "DE-BL", "Germany", [
        "Bayern Munich", "Dortmund", "RB Leipzig", "Leverkusen", "Union Berlin",
        "Freiburg", "Frankfurt", "Wolfsburg", "Stuttgart", "Hoffenheim", "Mainz",
        "Werder Bremen",
    ]),
    ("Ligue 1", "FR-L1", "France", [
        "PSG", "Marseille", "Lyon", "Monaco", "Lille", "Nice", "Rennes", "Lens",
        "Nantes", "Montpellier", "Strasbourg", "Toulouse",
    ]),
    ("Eredivisie", "NL-ED", "Netherlands", [
        "Ajax", "PSV", "Feyenoord", "AZ Alkmaar", "Twente", "Utrecht", "Vitesse",
        "Heerenveen", "Groningen", "Sparta Rotterdam", "NEC", "Go Ahead Eagles",
    ]),
    ("Primeira Liga", "PT-PL", "Portugal", [
        "Benfica", "Porto", "Sporting CP", "Braga", "Vitoria SC", "Boavista",
        "Rio Ave", "Famalicao", "Gil Vicente", "Estoril",
    ]),
    ("Championship", "GB-CH", "England", [
        "Leeds", "Leicester", "Southampton", "Norwich", "Watford", "Middlesbrough",
        "Sunderland", "Hull City", "Coventry", "Stoke City", "Preston", "Bristol City",
    ]),
    ("Scottish Premiership", "GB-SC", "Scotland", [
        "Celtic", "Rangers", "Aberdeen", "Hearts", "Hibernian", "Motherwell",
        "Dundee United", "St Mirren", "Kilmarnock", "Ross County",
    ]),
    ("Super Lig", "TR-SL", "Turkey", [
        "Galatasaray", "Fenerbahce", "Besiktas", "Trabzonspor", "Basaksehir",
        "Konyaspor", "Sivasspor", "Antalyaspor", "Kayserispor", "Alanyaspor",
    ]),
]

OU_LINES = ["0_5", "1_5", "2_5", "3_5", "4_5"]
CORNER_LINES = ["8_5", "9_5", "10_5"]
CARD_LINES = ["3_5", "4_5"]

# Markets graded for the track record. Keys match the frontend's MARKET_LABEL so the
# tiles render friendly names ("Match winner", "Both teams to score", ...).
GRADED_MARKETS = ("winner_1x2", "over_under", "btts", "corners", "cards")
# Believable per-(model, market) hit rates. ML edges out the statistical model slightly.
MARKET_ACCURACY = {
    "winner_1x2": {"math": 0.49, "ml": 0.53},
    "over_under": {"math": 0.55, "ml": 0.58},
    "btts":       {"math": 0.57, "ml": 0.60},
    "corners":    {"math": 0.52, "ml": 0.55},
    "cards":      {"math": 0.50, "ml": 0.52},
}
GRADED_PER_MODEL_MARKET = 180  # rows per model×market -> a few hundred graded per tile

# Notional "current time" for the sample day (UTC). Fixtures before it have finished, a
# window around it is live, later ones are still scheduled.
NOW_MIN = 17 * 60          # 17:00
MATCH_LEN_MIN = 115        # kickoff + this is full time
DAY_START_MIN = 11 * 60    # first kickoff 11:00
DAY_END_MIN = 21 * 60 + 30 # last kickoff 21:30


# --- helpers ------------------------------------------------------------------
def _poisson(lam: float) -> int:
    """Knuth's algorithm — small lambdas only (goals), no numpy dependency."""
    lam = max(0.05, lam)
    el, k, p = math.exp(-lam), 0, 1.0
    while True:
        k += 1
        p *= random.random()
        if p <= el:
            return k - 1


def _softmax3(a: float, b: float, c: float) -> tuple[float, float, float]:
    m = max(a, b, c)
    ea, eb, ec = math.exp(a - m), math.exp(b - m), math.exp(c - m)
    s = ea + eb + ec
    return round(ea / s, 4), round(eb / s, 4), round(ec / s, 4)


def _1x2_probs(home_xg: float, away_xg: float) -> tuple[float, float, float]:
    """Coherent 1X2 probs: scale with the expected-goals edge, plus a little noise."""
    diff = home_xg - away_xg
    ph, pd_, pa = _softmax3(
        0.55 * diff + 0.35 + random.uniform(-0.25, 0.25),   # home (incl. home advantage)
        0.15 + random.uniform(-0.2, 0.2),                    # draw
        -0.55 * diff + random.uniform(-0.25, 0.25),          # away
    )
    return ph, pd_, pa


def _status_and_score(kickoff_min: int, home_xg: float, away_xg: float):
    """Status for this kickoff + a (home, away) score for finished/live matches."""
    full_time = kickoff_min + MATCH_LEN_MIN
    if full_time <= NOW_MIN:
        hs, as_ = _poisson(home_xg), _poisson(away_xg)
        return "finished", hs, as_
    if kickoff_min <= NOW_MIN:
        # In progress: scale expected goals by how much of the match has elapsed.
        frac = min(0.9, max(0.15, (NOW_MIN - kickoff_min) / MATCH_LEN_MIN))
        return "live", _poisson(home_xg * frac), _poisson(away_xg * frac)
    return "scheduled", None, None


def _pred_row(fixture_id, league, lid, country, mday, kickoff, home, away, model,
              status, home_score, away_score):
    # Expected goals: ML tends to be a touch more decisive than the statistical model.
    spread = 0.9 if model == "ml" else 0.75
    home_xg = round(random.uniform(0.8, 1.9) + spread * random.random(), 2)
    away_xg = round(random.uniform(0.5, 1.5) + spread * random.random(), 2)

    ph, pd_, pa = _1x2_probs(home_xg, away_xg)
    label = "1" if ph >= pd_ and ph >= pa else ("2" if pa >= pd_ else "X")

    hg, ag = min(5, round(home_xg)), min(5, round(away_xg))
    btts = round(random.uniform(0.38, 0.72), 4)

    row = {
        "fixture_id": fixture_id,
        "date": mday.isoformat(),
        "kickoff_utc": kickoff.isoformat(),
        "league": league,
        "league_id": lid,
        "country": country,
        "season": "2026/2027",
        "home_team": home,
        "away_team": away,
        "status": status,
        "home_score": "" if home_score is None else home_score,
        "away_score": "" if away_score is None else away_score,
        "model": model,
        "pred_home_goals": home_xg,
        "pred_away_goals": away_xg,
        "most_likely_score": f"{hg}-{ag}",
        "most_likely_score_prob": round(random.uniform(0.09, 0.18), 4),
        "score_2": f"{hg}-{max(0, ag - 1)}" if hg >= ag else f"{hg + 1}-{ag}",
        "score_2_prob": round(random.uniform(0.06, 0.1), 4),
        "score_3": f"{hg + 1}-{ag}" if hg >= ag else f"{hg}-{ag + 1}",
        "score_3_prob": round(random.uniform(0.04, 0.08), 4),
        "prob_home_win": ph,
        "prob_draw": pd_,
        "prob_away_win": pa,
        "pred_1x2": label,
        "prob_btts_yes": btts,
        "prob_btts_no": round(1 - btts, 4),
        "pred_corners": round(random.uniform(8.0, 12.5), 1),
        "pred_cards": round(random.uniform(2.5, 5.5), 1),
        "prob_red_card": round(random.uniform(0.03, 0.14), 4),
        "confidence": round(max(ph, pd_, pa) * random.uniform(0.9, 1.05), 3),
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
    }

    # Over/under ladder — monotonically decreasing "over" as the line rises.
    total_xg = home_xg + away_xg
    for line in OU_LINES:
        thr = float(line.replace("_", "."))
        over = 1 / (1 + math.exp(-(total_xg - thr) * 1.1))
        over = round(min(0.97, max(0.03, over + random.uniform(-0.05, 0.05))), 4)
        row[f"prob_over_{line}"] = over
        row[f"prob_under_{line}"] = round(1 - over, 4)
    for line in CORNER_LINES:
        row[f"prob_corners_over_{line}"] = round(random.uniform(0.35, 0.72), 4)
    for line in CARD_LINES:
        row[f"prob_cards_over_{line}"] = round(random.uniform(0.3, 0.7), 4)
    return row


def _build_fixtures() -> list[dict]:
    """One pass of non-overlapping home/away pairings per league."""
    fixtures: list[dict] = []
    for league, lid, country, teams in LEAGUES:
        pool = teams[:]
        random.shuffle(pool)
        for i in range(0, len(pool) - 1, 2):
            fixtures.append({
                "league": league, "lid": lid, "country": country,
                "home": pool[i], "away": pool[i + 1],
            })
    random.shuffle(fixtures)  # interleave leagues so the time-spread mixes competitions
    return fixtures


def _graded_rows() -> list[dict]:
    """Historical graded verdicts -> realistic per-model/market track-record tiles."""
    rows: list[dict] = []
    choices = {
        "winner_1x2": ["1", "X", "2"],
        "over_under": ["over", "under"],
        "btts": ["yes", "no"],
        "corners": ["over", "under"],
        "cards": ["over", "under"],
    }
    gid = 5000
    for market in GRADED_MARKETS:
        opts = choices[market]
        for model in ("math", "ml"):
            acc = MARKET_ACCURACY[market][model]
            for _ in range(GRADED_PER_MODEL_MARKET):
                gid += 1
                predicted = random.choice(opts)
                correct = 1 if random.random() < acc else 0
                actual = predicted if correct else random.choice(
                    [o for o in opts if o != predicted]
                )
                graded_at = datetime.now(tz=timezone.utc) - timedelta(
                    days=random.randint(1, 60), hours=random.randint(0, 23)
                )
                rows.append({
                    "fixture_id": gid,
                    "model": model,
                    "market": market,
                    "predicted": predicted,
                    "actual": actual,
                    "correct": correct,
                    "graded_at": graded_at.isoformat(),
                })
    return rows


def main() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    mday = date.today()
    midnight = datetime.combine(mday, datetime.min.time(), tzinfo=timezone.utc)

    fixtures = _build_fixtures()
    n = len(fixtures)
    span = DAY_END_MIN - DAY_START_MIN

    pred_rows: list[dict] = []
    counts = {"scheduled": 0, "live": 0, "finished": 0}
    fid = 1000
    for idx, fx in enumerate(fixtures):
        fid += 1
        kickoff_min = DAY_START_MIN + round(idx * span / max(1, n - 1))
        kickoff_min = (kickoff_min // 5) * 5  # round to a tidy 5-minute slot
        kickoff = midnight + timedelta(minutes=kickoff_min)

        # Status + match score decided ONCE per fixture (shared by both model rows).
        ref_home_xg = random.uniform(1.0, 2.0)
        ref_away_xg = random.uniform(0.7, 1.6)
        status, home_score, away_score = _status_and_score(
            kickoff_min, ref_home_xg, ref_away_xg
        )
        counts[status] += 1

        for model in ("math", "ml"):
            pred_rows.append(_pred_row(
                fid, fx["league"], fx["lid"], fx["country"], mday, kickoff,
                fx["home"], fx["away"], model, status, home_score, away_score,
            ))

    graded_rows = _graded_rows()

    _write(os.path.join(DATA_DIR, "sample_latest_predictions.csv"), pred_rows)
    _write(os.path.join(DATA_DIR, "sample_graded_predictions.csv"), graded_rows)
    print(
        f"wrote {len(pred_rows)} prediction rows across {n} fixtures "
        f"({counts['finished']} finished, {counts['live']} live, "
        f"{counts['scheduled']} upcoming) and {len(graded_rows)} graded rows to {DATA_DIR}"
    )


def _write(path: str, rows: list[dict]) -> None:
    # Union of keys across rows (order-preserving; rows may differ in line families).
    fields: list[str] = []
    for r in rows:
        for k in r:
            if k not in fields:
                fields.append(k)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
