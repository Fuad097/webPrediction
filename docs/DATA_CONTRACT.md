# Data Contract — Football Predictor (Phase 1, PROVISIONAL)

> **Status: PROVISIONAL.** This contract is reconstructed from the documented
> behaviour of the separate `football-predictor` ML pipeline (a private repo we do
> **not** read or run). The real CSVs are delivered to an **AWS S3 bucket**; a sample
> has **not** yet been obtained. Every column name, type, and market mapping below is a
> best-effort guess to be **reconciled against a real S3 sample** before the schema is
> locked. See the [TO CONFIRM](#to-confirm-against-a-real-s3-sample) section at the end.

## 1. Source files (delivered to S3)

The bot runs daily at **21:00 America/Toronto** on GitHub Actions and writes these files.
The **website only reads them from S3** (never from GitHub, never the private repo).

| File | Grain (one row per…) | Purpose |
|------|----------------------|---------|
| `latest_predictions.csv` | match × model (~73 columns) | Current day's predictions, all markets, both models |
| `prediction_log.csv` | prediction made (append-only) | Historical record of every prediction emitted |
| `graded_predictions.csv` | prediction graded vs. result | Track record / accuracy once matches finished |

Two models produce a row each per match:

- **`model_math`** — statistical: Poisson / Dixon–Coles for score distribution, Elo for strength.
- **`model_ml`** — machine learning: LightGBM gradient-boosted trees.

> The ~73-column width of `latest_predictions.csv` is explained by: identity/fixture fields,
> then **per-market** probability columns, most of which come in families (e.g. one column per
> over/under line, one per scoreline in the top-N most-likely scores). The grouping below is the
> contract we build the DB from; exact column spellings are TO CONFIRM.

---

## 2. Column groups — `latest_predictions.csv`

Types: `str`, `int`, `float` (probabilities are floats in **0.0–1.0** unless noted), `datetime`
(ISO 8601, UTC unless a tz is given), `date` (YYYY-MM-DD).

### 2.1 Identity / fixture
| Column (provisional) | Type | Notes |
|----------------------|------|-------|
| `fixture_id` | int/str | Natural key for a match. **Primary join key.** |
| `date` | date | Match date (local or UTC — TO CONFIRM). |
| `kickoff_utc` | datetime | Kickoff in UTC. May be `kickoff` + tz instead. |
| `league` | str | League name or code. |
| `league_id` | int/str | Stable league identifier (if present). |
| `country` | str | Country of the league. |
| `season` | str/int | Season label. |
| `home_team` | str | Home side. |
| `away_team` | str | Away side. |
| `home_team_id` | int/str | Stable team id (if present). |
| `away_team_id` | int/str | Stable team id (if present). |
| `status` | str | Scheduled / live / finished (if present). |
| `model` | str | `math` or `ml` — **together with `fixture_id` forms the natural key.** |

### 2.2 Most-likely score (guest-visible)
| Column (provisional) | Type | Market | Notes |
|----------------------|------|--------|-------|
| `pred_home_goals` | float/int | Score | Expected/most-likely home goals. |
| `pred_away_goals` | float/int | Score | Expected/most-likely away goals. |
| `most_likely_score` | str | Score | e.g. `"1-1"`. **The only field guests see.** |
| `most_likely_score_prob` | float | Score | Probability of that exact scoreline. |
| `score_2_*`, `score_3_*` | str/float | Score | 2nd/3rd most-likely scorelines + probs (families). |

### 2.3 1X2 — match winner
| Column (provisional) | Type | Market |
|----------------------|------|--------|
| `prob_home_win` | float | 1X2 |
| `prob_draw` | float | 1X2 |
| `prob_away_win` | float | 1X2 |
| `pred_1x2` | str | 1X2 (argmax label: `1`/`X`/`2`) |

### 2.4 Over/Under goals (0.5 – 4.5)
One pair of columns per line. Lines: **0.5, 1.5, 2.5, 3.5, 4.5**.
| Column (provisional) | Type | Market |
|----------------------|------|--------|
| `prob_over_0_5` … `prob_over_4_5` | float | O/U goals |
| `prob_under_0_5` … `prob_under_4_5` | float | O/U goals |

### 2.5 BTTS — both teams to score
| Column (provisional) | Type | Market |
|----------------------|------|--------|
| `prob_btts_yes` | float | BTTS |
| `prob_btts_no` | float | BTTS |

### 2.6 Corners
| Column (provisional) | Type | Market | Notes |
|----------------------|------|--------|-------|
| `pred_corners` | float | Corners | Expected total corners. |
| `prob_corners_over_*` | float | Corners | Over lines (e.g. 8.5, 9.5, 10.5) — TO CONFIRM lines. |

### 2.7 Cards
| Column (provisional) | Type | Market | Notes |
|----------------------|------|--------|-------|
| `pred_cards` | float | Cards | Expected total cards (yellow-equiv). |
| `prob_cards_over_*` | float | Cards | Over lines (e.g. 3.5, 4.5) — TO CONFIRM lines. |

### 2.8 Red card
| Column (provisional) | Type | Market |
|----------------------|------|--------|
| `prob_red_card` | float | Red card (probability at least one red shown) |

### 2.9 Model meta (optional)
| Column (provisional) | Type | Notes |
|----------------------|------|-------|
| `confidence` | float | Model's own confidence, if emitted. |
| `generated_at` | datetime | When the row was produced. |

---

## 3. `prediction_log.csv` (append-only history)

Superset of the identity + prediction fields above, plus **when** the prediction was made.
Used to reconstruct history and to join against results for grading.

| Column (provisional) | Type | Notes |
|----------------------|------|-------|
| `logged_at` | datetime | When this prediction row was recorded. |
| `fixture_id` | int/str | Join key. |
| `model` | str | `math` / `ml`. |
| *(market fields)* | — | Same families as §2. |

## 4. `graded_predictions.csv` (track record)

A prediction row joined to the **actual result**, with a correctness verdict per market.
This is the source for `track_record`.

| Column (provisional) | Type | Notes |
|----------------------|------|-------|
| `fixture_id` | int/str | Join key. |
| `model` | str | `math` / `ml`. |
| `market` | str | Which market this grade is for (`1x2`, `ou_2_5`, `btts`, …). |
| `predicted` | str | Predicted outcome label. |
| `actual` | str | Actual outcome label. |
| `correct` | int/bool | 1 if the prediction was right. |
| `graded_at` | datetime | When grading happened. |
| `home_score` / `away_score` | int | Final score. |

> The graded file may instead be **wide** (one row per fixture×model with a `*_correct` flag per
> market) rather than **long** (one row per fixture×model×market). The ingest layer (Phase 3)
> normalises whichever shape arrives into the long `track_record` aggregation. **TO CONFIRM.**

---

## 5. Market → column map (what the DB and API group by)

| Market key (ours) | Guest sees? | Source columns (provisional) |
|-------------------|-------------|------------------------------|
| `score` | **YES** | `most_likely_score`, `most_likely_score_prob`, `pred_home_goals`, `pred_away_goals` |
| `winner_1x2` | no | `prob_home_win`, `prob_draw`, `prob_away_win`, `pred_1x2` |
| `over_under` | no | `prob_over_*`, `prob_under_*` |
| `btts` | no | `prob_btts_yes`, `prob_btts_no` |
| `corners` | no | `pred_corners`, `prob_corners_over_*` |
| `cards` | no | `pred_cards`, `prob_cards_over_*` |
| `red_card` | no | `prob_red_card` |
| `track_record` | no | from `graded_predictions.csv` |

**Access rule (enforced server-side, Phase 4):** guests and expired-trial users get **only** the
`score` market; trial-active and subscribed users get every market plus `track_record`.

---

## 6. Natural keys & idempotency (drives ingest + DB uniqueness)

- A **match** is identified by `fixture_id`.
- A **prediction** is identified by `(fixture_id, model)` → unique constraint in the DB.
- Ingest is **upsert on these keys** so re-running a day is safe (Phase 3).
- `track_record` is aggregated per `(model, market)` and refreshed from the graded file.

---

## 7. TO CONFIRM against a real S3 sample

Lock these the moment a real `latest_predictions.csv` is pulled from S3:

1. **Exact column names and casing** for every field above (snake_case? camelCase? abbreviations?).
2. **The real ~73 columns** — list them and map each to a market group; note any we missed.
3. Whether `model` is a column (long form) or whether math/ml are **separate files** / column suffixes.
4. Over/under **lines actually emitted** (is it really 0.5–4.5 in 1.0 steps?).
5. Corners & cards **lines** (which over thresholds) and whether probabilities or just expected counts.
6. Datetime handling: is kickoff UTC, local, or date-only? Timezone column present?
7. Probability scale: 0–1 floats vs 0–100 percentages.
8. How "most-likely score" alternates are encoded (top-N columns vs a single string).
9. `graded_predictions.csv` shape: **long vs wide** (see §4 note).
10. Primary key stability of `fixture_id` across days / re-runs.
11. Any league filter or the full ~30-league set, and whether `league_id` is stable.

Until these are confirmed, the Phase 2 DB schema stores market data in a way that tolerates
column drift (typed core columns + a JSON `raw`/`extra` blob for anything unmapped), so a schema
change when the real sample lands is a migration, not a rewrite.
