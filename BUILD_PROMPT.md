# Football Predictor — Website Build Prompt (Phases 1–6)

> Paste this into Claude Code opened in the **webPrediction** repo, or tell Claude Code:
> "Read `BUILD_PROMPT.md` and start Phase 1." The design/UI skills are already installed
> in `.claude/skills/` and the 21st MCP server is configured in `.mcp.json`.

---

## Your role

You are building the **Football Predictor website** inside this repository (`webPrediction`).

There is an existing, separate project — `football-predictor` — a Python ML pipeline that
runs daily at 21:00 (Toronto) on GitHub Actions, predicts ~30 leagues' matches, and commits
output files (`predictions/latest_predictions.csv`, daily `.md` reports,
`prediction_log.csv`, `graded_predictions.csv`) to its own repo.

**Do not modify or run that ML pipeline.** The website only *reads* its CSV output. The bot
stays on GitHub Actions; the site is a lightweight reader + user/subscription layer on top.

---

## Golden rules (follow on every step)

1. **Commit every new or changed file as you go**, in small logical commits, each with a
   clear message explaining *what the file does and why it exists* (not just "add file").
   Example: `feat(api): add predictions router — serves /predictions?date= from Postgres`.
   One concern per commit; never batch the whole phase into one commit. Push after each phase.
2. **Never commit secrets.** API keys, JWT secret, DB password, Stripe keys go in `.env`
   (git-ignored). Always keep an up-to-date `.env.example` with placeholder values committed.
3. **Phase-gated.** Finish and verify a phase (it runs / tests pass) before starting the next.
   At the end of each phase, write a 2–4 line summary of what was built and what's next.
4. **Use the installed design skills for all UI work** (see Phase 6). Let the UI be
   interesting and genuinely user-friendly, not a generic template.
5. **Ask before irreversible or ambiguous choices** (exact prices, payment specifics, domain).
   Where a value is still open, read it from config/env with a sensible default and a TODO.

---

## Tech stack (fixed by the plan)

| Layer | Choice |
|-------|--------|
| Backend | **FastAPI** (Python) — async, auto OpenAPI docs, same language as the bot |
| Frontend | **React + Tailwind** (Vite) |
| Database | **PostgreSQL** |
| Background jobs | **Celery + Redis** (or a simple cron script) — for the daily CSV ingest |
| Auth | **JWT** (email + password; Google sign-in optional/later) |
| Payments | **Stripe**, behind a provider-agnostic billing layer (see Phase 5) |
| Local dev | **docker-compose** (postgres + redis + api + frontend) for a reproducible env |

**Scope of this prompt: Phases 1–6 only** (a working app in local/dev).
Dockerization for deploy, AWS (EC2/RDS/S3), and backup/monitoring are **Phases 7–9 and out
of scope here** — do not set those up yet. Keep the code deploy-friendly (12-factor, env-based
config) so Phases 7–9 are easy later.

---

## Repository layout to create

```
webPrediction/
├── backend/            # FastAPI app
│   ├── app/
│   │   ├── main.py
│   │   ├── core/        # config, security (JWT), db session
│   │   ├── models/      # SQLAlchemy models
│   │   ├── schemas/     # Pydantic schemas
│   │   ├── routers/     # predictions, auth, subscriptions, webhooks
│   │   ├── services/    # access-level logic, billing abstraction
│   │   └── ingest/      # CSV -> Postgres loader
│   ├── alembic/         # DB migrations
│   ├── tests/
│   ├── requirements.txt (or pyproject.toml)
│   └── .env.example
├── frontend/           # React + Tailwind (Vite)
│   ├── src/
│   └── .env.example
├── docker-compose.yml  # postgres + redis + api + frontend (dev)
└── README.md           # how to run locally
```

---

## Access model (three levels)

| Level | Sees | Condition |
|-------|------|-----------|
| **Guest** | Only the predicted **score** (e.g. 1–1, 1–2) | No registration |
| **Account + trial** | The **full report** (all markets) | First **3 days** after signup, free |
| **Subscriber** | The **full report** | Active paid subscription |

Enforce this **server-side** (never trust the client). The API returns a trimmed payload for
guests/expired-trial users and the full payload only for trial-active or subscribed users.

Markets in the full report (from the bot): **1X2 (winner), over/under goals (0.5–4.5),
BTTS, corners, cards, red-card probability, most-likely score**, plus the model's
**track record / accuracy** (from `graded_predictions.csv` / `prediction_log.csv`).

---

## Phases

### Phase 1 — Analysis (confirm the data contract)
- Read the real **`predictions/latest_predictions.csv`** from the `football-predictor` repo
  (owner/URL will be provided — ask the user for it if not attached). It has ~73 columns,
  one row per *match × model*.
- Also inspect `prediction_log.csv` and `graded_predictions.csv` (track record).
- Produce `docs/DATA_CONTRACT.md`: the exact column list, types, which columns map to which
  market, the two models (`model_math` = Poisson/Dixon-Coles/Elo; `model_ml` = LightGBM),
  and how daily commits/updates are detected.
- **Deliverable:** a confirmed schema the DB design is built from. Commit it.

### Phase 2 — Database design
- Design and migrate (Alembic) these tables (reconcile fields with Phase 1's real columns):
  - `matches` — fixture id, league, home/away team, kickoff (UTC), date, status.
  - `predictions` — FK to match, model (`math`/`ml`), all market fields, most-likely score,
    probabilities; unique on (match, model). A guest-visible subset flagged clearly.
  - `track_record` — per model/market historical accuracy (from graded predictions).
  - `users` — id, email (unique), password hash, created_at, trial_start, role.
  - `subscriptions` — FK user, plan (monthly/quarterly/yearly), status, current_period_end,
    stripe_customer_id, stripe_subscription_id, provider (default `stripe`).
- **Deliverable:** Postgres schema + migrations that run cleanly. Commit each model + migration.

### Phase 3 — Ingest (CSV → Postgres)
- A job (Celery task or standalone script runnable by cron) that, once per day:
  pulls the latest `latest_predictions.csv`, parses it, upserts into `matches` / `predictions`,
  and refreshes `track_record` from graded files. Idempotent (safe to re-run).
- How it pulls the CSV: raw GitHub URL (or GitHub API / webhook on the bot's commit).
- **Deliverable:** running the job loads a day's predictions into the DB. Log row counts.
  Add a `make ingest` / documented command. Commit.

### Phase 4 — API + auth
- FastAPI endpoints:
  - `GET /predictions?date=YYYY-MM-DD` — list matches + predictions, **trimmed by access level**.
  - `GET /match/{id}` — single match full/trimmed by access level.
  - `GET /track-record` — model accuracy.
  - `POST /auth/register`, `POST /auth/login` (JWT), `GET /auth/me`.
- Access-level dependency that reads the user (if any) and decides guest/trial/subscriber,
  then shapes the response. Trial = `now < trial_start + 3 days`.
- **Deliverable:** working backend with auth; OpenAPI docs at `/docs`. Add tests for the
  access-level trimming (guest vs trial vs subscriber). Commit per router.

### Phase 5 — Payments (Stripe, provider-agnostic)
- A `BillingProvider` interface; `StripeProvider` is the first implementation. Subscription
  status is the **source of truth in our `subscriptions` table**, updated by Stripe webhooks —
  Stripe is just one provider so a local AZ method (m10 / bank gateway / USDT) can be added
  later without rewriting billing.
- Endpoints: start checkout (monthly/quarterly/yearly), `POST /webhooks/stripe`
  (verify signature; handle created/updated/canceled/payment_failed), customer portal link.
- 3-day trial handled at signup (no card) OR via Stripe trial — pick one and document it.
- Prices and plan IDs come from env/config (exact amounts are an open decision — leave
  placeholders + TODO). **Never log or commit Stripe secrets.**
- **Deliverable:** a user can subscribe in Stripe test mode and their access flips to
  subscriber via webhook. Commit.

### Phase 6 — Frontend (React + Tailwind)
- Pages: **home / predictions list** (match cards; guests see score only with a clear
  "unlock full report" prompt), **match detail** (all markets + model accuracy),
  **login / register**, **subscription/pricing** page, **account** page (trial/subscription
  status).
- Connect to the API; store JWT; reflect access level in the UI (locked sections for guests
  and expired trials with a clean upsell, not a wall of nothing).
- **UI direction — use the installed design skills (do this, don't hand-roll a template):**
  1. Start with **`hallmark`** to establish a real design direction and build the pages so
     they look *designed, not generated*. Use **`21st-ui-reference`** to look at how good
     sports/data and dashboard UIs solve these problems first (sign in to 21st when prompted),
     and **`21st-ui-explore`** to compare 2–3 directions before committing to one.
  2. Build with **`21st-ui-build`** where fetching/adapting real components helps.
  3. Before finishing, run **`unslop`** and **`21st-ui-review`** to remove AI-looking tells
     (purple gradients, glow, emoji labels, uneven spacing) and fix accessibility/responsive
     issues. Optionally use **`hairline`** for a distinctive hero/empty-state illustration.
  - Make it **interesting and user-friendly**: fast to scan, big clear predictions, the
    model's track record visible (it builds trust), responsive, good dark mode.
- **Deliverable:** a working site against the dev API, all three access levels visible. Commit per page.

---

## Definition of done (for this prompt's scope)
- `docker-compose up` brings up postgres + redis + api + frontend locally.
- Ingest loads a real day of predictions.
- A guest sees only scores; a fresh account sees the full report for 3 days; a Stripe
  test-mode subscriber keeps full access; an expired-trial, non-subscriber is trimmed again.
- `.env.example` is complete; no secrets in git history.
- README explains how to run everything locally.

## Open decisions to confirm with the user (don't block on these — use placeholders)
- Exact prices: monthly / quarterly / yearly amounts (+ currency).
- AZ local payment method (m10 / local bank gateway / USDT) and when to add it — **later**.
- Domain name — not needed for Phases 1–6.
- `football-predictor` repo location (owner/repo or raw CSV URL) — **needed for Phase 1**.
