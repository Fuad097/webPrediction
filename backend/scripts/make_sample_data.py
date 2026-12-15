"""Generate sample prediction + graded CSVs for local dev / tests.

The real files come from S3 (DATA_CONTRACT §1); until a real sample is available this
script produces plausibly-shaped data matching the PROVISIONAL contract so the ingest
pipeline, API and frontend can be exercised end to end. Output lands in `data/` with a
`sample_` prefix (the only CSVs git tracks — see .gitignore).

    python backend/scripts/make_sample_data.py
"""
from __future__ import annotations

import csv
import os
import random
from datetime import date, datetime, timedelta, timezone

random.seed(42)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA_DIR = os.path.join(ROOT, "data")

LEAGUES = [
    ("Premier League", "GB-PL", "England"),
    ("La Liga", "ES-LL", "Spain"),
    ("Serie A", "IT-SA", "Italy"),
    ("Bundesliga", "DE-BL", "Germany"),
]
TEAMS = {
    "GB-PL": ["Arsenal", "Chelsea", "Liverpool", "Man City", "Spurs", "Newcastle"],
    "ES-LL": ["Real Madrid", "Barcelona", "Atletico", "Sevilla", "Valencia", "Betis"],
    "IT-SA": ["Inter", "Milan", "Juventus", "Napoli", "Roma", "Lazio"],
    "DE-BL": ["Bayern", "Dortmund", "Leipzig", "Leverkusen", "Union", "Freiburg"],
}
OU_LINES = ["0_5", "1_5", "2_5", "3_5", "4_5"]
CORNER_LINES = ["8_5", "9_5", "10_5"]
CARD_LINES = ["3_5", "4_5"]


def _probs3():
    a, b, c = random.random(), random.random(), random.random()
    s = a + b + c
    return round(a / s, 4), round(b / s, 4), round(c / s, 4)


def _row(fixture_id, league, lid, country, mday, kickoff, home, away, model):
    ph, pd_, pa = _probs3()
    hg, ag = random.randint(0, 3), random.randint(0, 3)
    label = "1" if ph >= pd_ and ph >= pa else ("2" if pa >= pd_ else "X")
    btts = round(random.uniform(0.35, 0.75), 4)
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
        "status": "scheduled",
        "model": model,
        "pred_home_goals": round(random.uniform(0.6, 2.4), 2),
        "pred_away_goals": round(random.uniform(0.4, 2.0), 2),
        "most_likely_score": f"{hg}-{ag}",
        "most_likely_score_prob": round(random.uniform(0.08, 0.18), 4),
        "score_2": f"{hg}-{ag + 1}",
        "score_2_prob": round(random.uniform(0.05, 0.1), 4),
        "score_3": f"{hg + 1}-{ag}",
        "score_3_prob": round(random.uniform(0.04, 0.09), 4),
        "prob_home_win": ph,
        "prob_draw": pd_,
        "prob_away_win": pa,
        "pred_1x2": label,
        "prob_btts_yes": btts,
        "prob_btts_no": round(1 - btts, 4),
        "pred_corners": round(random.uniform(8.0, 12.0), 1),
        "pred_cards": round(random.uniform(2.5, 5.5), 1),
        "prob_red_card": round(random.uniform(0.03, 0.12), 4),
        "confidence": round(random.uniform(0.5, 0.9), 3),
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
    }
    base = random.uniform(0.5, 0.95)
    for i, line in enumerate(OU_LINES):
        over = round(max(0.02, base - i * 0.2), 4)
        row[f"prob_over_{line}"] = over
        row[f"prob_under_{line}"] = round(1 - over, 4)
    for line in CORNER_LINES:
        row[f"prob_corners_over_{line}"] = round(random.uniform(0.3, 0.7), 4)
    for line in CARD_LINES:
        row[f"prob_cards_over_{line}"] = round(random.uniform(0.3, 0.7), 4)
    return row, label, hg, ag


def main() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    mday = date.today()
    pred_rows: list[dict] = []
    graded_rows: list[dict] = []
    fid = 1000

    for league, lid, country in LEAGUES:
        teams = TEAMS[lid][:]
        random.shuffle(teams)
        for i in range(0, len(teams) - 1, 2):
            fid += 1
            home, away = teams[i], teams[i + 1]
            kickoff = datetime.combine(
                mday, datetime.min.time(), tzinfo=timezone.utc
            ) + timedelta(hours=14 + i)
            for model in ("math", "ml"):
                row, label, hg, ag = _row(
                    fid, league, lid, country, mday, kickoff, home, away, model
                )
                pred_rows.append(row)
                # A graded row for a PAST fixture (yesterday) so track record is non-empty.
                actual = random.choice(["1", "X", "2"])
                for market, pred, act in (
                    ("1x2", label, actual),
                    ("btts", "yes", random.choice(["yes", "no"])),
                    ("ou_2_5", "over", random.choice(["over", "under"])),
                ):
                    graded_rows.append(
                        {
                            "fixture_id": fid - 500,
                            "model": model,
                            "market": market,
                            "predicted": pred,
                            "actual": act,
                            "correct": 1 if pred == act else 0,
                            "graded_at": (
                                datetime.now(tz=timezone.utc) - timedelta(days=1)
                            ).isoformat(),
                        }
                    )

    _write(os.path.join(DATA_DIR, "sample_latest_predictions.csv"), pred_rows)
    _write(os.path.join(DATA_DIR, "sample_graded_predictions.csv"), graded_rows)
    print(f"wrote {len(pred_rows)} prediction rows, {len(graded_rows)} graded rows to {DATA_DIR}")


def _write(path: str, rows: list[dict]) -> None:
    # Union of keys across rows (rows are uniform here, but be safe).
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
