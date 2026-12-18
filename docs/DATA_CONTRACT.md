# Data Contract — Football Predictor

> **Status: REAL.** Reconciled against a live pull from the production S3 bucket on
> **2026-12-17** (manifest `schema_version` `1.0.0`). Column names, types and the
> market mapping below match the actual `predictions.csv` and `track_record.csv`. The
> ingest layer stays drift-tolerant (typed core columns + a JSON `extra` catch-all), so a
> new column is absorbed automatically and only a genuinely new market needs code.

## 1. Source (AWS S3)

The bot runs daily at **21:00 America/Toronto** and uploads its output to S3. The website
reads **only** from S3 (never GitHub, never the private bot repo).

- Bucket: `football-predictor-data-8352586` · Region: `ca-central-1` · Prefix: `latest/`

| Key (under `latest/`) | Ingested? | Grain | Purpose |
|-----------------------|-----------|-------|---------|
| `predictions.csv` | **YES** | match × model (113 cols) | Current week's predictions, all markets, both models |
| `track_record.csv` | **YES** | graded prediction (28 cols) | Per-prediction grading vs. result → accuracy |
| `manifest.json` | read-only | — | File list + per-file `sha256` (used to skip unchanged files) |
| `all_predictions.csv` | **NO** | — | Full history (~70 MB) — deliberately **not** ingested |
| `predictions.json` | no | — | JSON mirror of predictions (site uses the CSV) |
| `weeks.json` | no | — | Week index for the bot's own site |

Two models emit one row each per match (the `model` column):

- **`math`** — statistical: Poisson / Dixon–Coles for the score distribution, Elo for strength.
- **`ml`** — machine learning: gradient-boosted trees (HistGradientBoosting).

### `manifest.json`

```jsonc
{
  "schema_version": "1.0.0",
  "generated_at": "2026-12-17T23:28:28+00:00",
  "git_sha": "…", "week": "2026-W51",
  "week_start": "2026-12-14", "week_end": "2026-12-20",
  "prefix": "latest/", "cache_control": "max-age=300", "run_url": "https://…",
  "files": [ { "key": "latest/predictions.csv", "bytes": 929881,
               "sha256": "069f…", "content_type": "text/csv" }, … ],
  "missing": []
}
```

The ingest reads each file's `sha256` and skips re-ingesting a file whose sha256 is
unchanged since the last run (state in `backend/.ingest_state.json`).

---

## 2. `predictions.csv` — columns (113)

**Probabilities are percentages in `0–100`** (e.g. `home_win_pct = 43.17`). The ingest
normalises every `*_pct` to a `0.0–1.0` float (`columns.to_prob`). Types: `str`, `int`,
`float`, `datetime` (ISO 8601, UTC).

### 2.1 Identity / fixture → `matches`
| Column | Type | Maps to | Notes |
|--------|------|---------|-------|
| `match_id` | str | `Match.fixture_id` | **Natural key**, slug `league:date:home:away` (≤ ~80 chars). |
| `api_fixture_id` | int | `extra` | Upstream API fixture id. |
| `league_id` | str | `Match.league_id` **and** `Match.league` | e.g. `isr_premier_league`. No separate display name / country in the feed. |
| `season` | str | `Match.season` | e.g. `2026-27`. |
| `match_date` | datetime | `Match.match_date` (date) **and** `Match.kickoff_utc` (full ts) | Tz-aware kickoff, e.g. `2026-12-18 12:00:00+00:00`. |
| `home_team`, `away_team` | str | `Match.home_team` / `away_team` | Display names. |
| `model` | str | `Prediction.model` | `math` \| `ml`; with `match_id` forms the prediction key. |
| `marker` | str | `extra` | UI marker emoji (🔵 math / 🔴 ml). |
| `model_version` | str | `extra` | Exact model build string. |
| `predicted_at` | datetime | `Prediction.generated_at` | When the row was produced. |

> The feed has **no** `status`, `home_score`, `away_score` columns (predictions are for
> upcoming fixtures). Ingested matches default to `status = "scheduled"`; final scores live
> in `track_record.csv`.

### 2.2 Most-likely score (guest-visible) → `Prediction`
| Column | Type | Maps to |
|--------|------|---------|
| `most_likely_score` | str (`"1-1"`) | `most_likely_score` |
| `top_scores` | str | `most_likely_score_prob` (first entry) + `alt_scores` (rest) |
| `exp_home_goals`, `exp_away_goals` | float | `pred_home_goals`, `pred_away_goals` |

`top_scores` packs the ranked list as `"1-1:13.6|1-0:11.6|0-0:9.9"` (score:percent). The
first entry's probability becomes `most_likely_score_prob`; ranks 2..N become
`alt_scores = [{"score": "1-0", "prob": 0.116}, …]`.

### 2.3 1X2 — match winner → `Prediction`
| Column | Type | Maps to |
|--------|------|---------|
| `home_win_pct`, `draw_pct`, `away_win_pct` | float (pct) | `prob_home_win`, `prob_draw`, `prob_away_win` |
| *(derived)* | str | `pred_1x2` — argmax `1`/`X`/`2` (no source column) |

### 2.4 Over/Under goals → `Prediction.over_under` (JSON `{line: {over, under}}`)
`over_0_5_pct`/`under_0_5_pct` … `over_4_5_pct`/`under_4_5_pct` (lines **0.5–4.5**).

### 2.5 BTTS — both teams to score → `Prediction`
| Column | Type | Maps to |
|--------|------|---------|
| `btts_yes_pct` | float (pct) | `prob_btts_yes` |
| *(derived)* | float | `prob_btts_no` = 1 − yes (no source column) |

### 2.6 Corners → `Prediction`
| Column | Type | Maps to |
|--------|------|---------|
| `exp_total_corners` | float | `pred_corners` |
| `corners_over_7_5_pct` … `corners_over_11_5_pct` | float (pct) | `corners_over` (JSON `{line: prob}`) |
| `corners_under_*`, `exp_home_corners`, `exp_away_corners`, `home_corners_over_*`, `away_corners_over_*` | float | `extra` |

### 2.7 Cards → `Prediction`
| Column | Type | Maps to |
|--------|------|---------|
| `exp_total_cards` | float | `pred_cards` |
| `cards_over_2_5_pct` … `cards_over_5_5_pct` | float (pct) | `cards_over` (JSON `{line: prob}`) |
| `cards_under_*`, `exp_home_cards`, `exp_away_cards`, `home_cards_over_*`, `away_cards_over_*` | float | `extra` |

### 2.8 Red card → `Prediction`
| Column | Type | Maps to |
|--------|------|---------|
| `red_card_pct` | float (pct) | `prob_red_card` |

### 2.9 Everything else → `Prediction.extra` (JSON catch-all)
Captured as-is for later use, not yet promoted to typed columns:

- **Double chance:** `dc_1x_pct`, `dc_12_pct`, `dc_x2_pct`
- **Half-time:** `ht_home_win_pct`, `ht_draw_pct`, `ht_away_win_pct`, `exp_ht_home_goals`,
  `exp_ht_away_goals`, `ht_most_likely_score`, `ht_over_0_5_pct … ht_over_4_5_pct`, `ht_basis`
- **Asian handicap (home):** `ah_home_m2_5_pct … ah_home_2_5_pct` (0.25 steps)
- **Team goals:** `home_over_0_5_goals_pct … home_over_3_5_goals_pct`, `away_over_*_goals_pct`
- **Misc:** `exp_total_goals`, `cards_basis`, `corners_basis`, `notes`, `drivers`
  (ML feature contributions JSON), `marker`, `model_version`, `api_fixture_id`

---

## 3. `track_record.csv` — columns (28) → `track_record`

**Wide shape:** one row per graded (match × model), with a boolean verdict per market.
The ingest aggregates to per-`(model, market)` counts and refreshes the whole table each
run (idempotent).

| Column | Type | Notes |
|--------|------|-------|
| `match_id` | str | Fixture slug (join key; not stored on `track_record`). |
| `league_id`, `match_date`, `home_team`, `away_team` | — | Context. |
| `model` | str | `math` \| `ml`. |
| `model_version`, `predicted_at` | — | Provenance. |
| `result` | str | Actual 1X2 outcome `H`/`D`/`A`. |
| `home_goals`, `away_goals` | int | Final score. |
| `home_win_pct`, `draw_pct`, `away_win_pct` | float | Probs at prediction time. |
| `predicted_outcome` | str | `H`/`D`/`A`. |
| `p_actual_outcome`, `log_loss`, `brier` | float | Calibration metrics. |
| `outcome_correct` | bool | **Market verdict** → `outcome`. |
| `over_1_5_correct`, `over_2_5_correct`, `over_3_5_correct` | bool | → `over_1_5` / `over_2_5` / `over_3_5`. |
| `btts_correct` | bool | → `btts`. |
| `score_top1_hit`, `score_top3_hit` | bool/NaN | → `score_top1` / `score_top3` (NaN = ungraded, skipped). |
| `goals_error`, `corners_error`, `cards_error` | float | Regression errors (not aggregated into accuracy). |

**Aggregation:** every `*_correct` / `*_hit` column is a market verdict. For each
`(model, market)` the ingest counts graded rows and correct rows →
`graded_count`, `correct_count`, `accuracy = correct/graded`. Markets produced:
`outcome`, `over_1_5`, `over_2_5`, `over_3_5`, `btts`, `score_top1`, `score_top3`
(× 2 models = 14 rows).

---

## 4. Market → column map

| Market key (ours) | Guest sees? | Source columns |
|-------------------|-------------|----------------|
| `score` | **YES** | `most_likely_score`, `top_scores`, `exp_home_goals`, `exp_away_goals` |
| `winner_1x2` | no | `home_win_pct`, `draw_pct`, `away_win_pct` |
| `over_under` | no | `over_*_pct`, `under_*_pct` |
| `btts` | no | `btts_yes_pct` |
| `corners` | no | `exp_total_corners`, `corners_over_*_pct` |
| `cards` | no | `exp_total_cards`, `cards_over_*_pct` |
| `red_card` | no | `red_card_pct` |
| `track_record` | no | aggregated from `track_record.csv` |

**Access rule (enforced server-side):** guests and expired-trial users get **only** the
`score` market; trial-active and subscribed users get every market plus `track_record`.

---

## 5. Natural keys & idempotency

- A **match** is identified by `match_id` (the slug) → `Match.fixture_id` (unique, `String(128)`).
- A **prediction** is identified by `(match_id, model)` → unique `(match_id, model)` in the DB.
- Ingest **upserts** on these keys, so re-running a day converges to the same state.
- `track_record` is **replaced** each run from the graded file (aggregated per model/market).

---

## 6. Normalisation rules (ingest)

1. **Headers** lowercased, non-alphanumerics → `_` (`columns.normalize_header`).
2. **Percentages** `0–100` → `0.0–1.0`, clamped (`to_prob`).
3. **Models** mapped to canonical `math` / `ml` (`normalize_model`).
4. **Line families** (`over_/under_`, `corners_over_`, `cards_over_`) discovered by prefix,
   trailing `_pct` stripped, line read as e.g. `2.5` — new lines need no code change.
5. **`top_scores`** string parsed into the primary probability + ranked alternates.
6. **Derived** when the feed omits them: `prob_btts_no` (= 1 − yes), `pred_1x2` (argmax).
7. Anything unmapped and non-empty lands in `Prediction.extra` (JSON) — lossless.
