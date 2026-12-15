# Football Predictor — Website Build Prompt (Phases 1–6)

> Paste this into Claude Code opened in the **webPrediction** repo, or tell Claude Code:
> "Read `BUILD_PROMPT.md` and start Phase 1." The design/UI skills are already installed
> in `.claude/skills/` and the 21st MCP server is configured in `.mcp.json`.

---

## Your role

You are building the **Football Predictor website** inside this repository (`webPrediction`).

There is an existing, separate project — `football-predictor` — a Python ML pipeline that
runs daily at 21:00 (Toronto) on GitHub Actions, predicts ~30 leagues' matches, and produces
output files (`latest_predictions.csv`, daily `.md` reports, `prediction_log.csv`,
`graded_predictions.csv`). **That repo is private.** Its CSV output is delivered to an
**AWS S3 bucket**, and the website reads the CSVs **from S3** — not from GitHub.

**Do not modify or run that ML pipeline, and do not try to read its private repo.** The
website only *reads* its CSV output from the S3 bucket; the bot stays on GitHub Actions, and
the site is a lightweight reader + user/subscription layer on top.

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

### Runtime requirements (read before installing anything)
- **Use Python 3.12** (3.13 is also fine). **Do NOT use Python 3.14 / 3.15.**
  `pydantic-core` (pulled in by FastAPI/pydantic) has **no prebuilt wheels for 3.14/3.15** on
  PyPI, and building it from source needs the Rust toolchain (PyO3 supports ≤3.13) — so the
  install fails with `pydantic-core` build errors. (This already happened once on a machine
  that only had Python 3.15.)
- Create the venv **explicitly with 3.12**, don't rely on the default `python`:
  ```bash
  py -3.12 -m venv .venv            # Windows launcher; or: python3.12 -m venv .venv
  source .venv/Scripts/activate     # bash; PowerShell: .venv\Scripts\Activate.ps1
  python --version                  # must print 3.12.x before installing
  ```
- Pin it so it can't regress: commit a `.python-version` file containing `3.12`, and set
  `requires-python = ">=3.12,<3.14"` in the backend's `pyproject.toml` / project metadata.
- **Node 20 LTS** for the frontend (Vite).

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

### Phase 1 — Analysis (define the data contract)
- **Do not try to read the private `football-predictor` repo.** Its CSVs are delivered to an
  **S3 bucket**, and a real sample will be provided later. For now, build the data contract
  from the documented outputs below and keep it easy to reconcile with the real columns later.
- Expected files: `latest_predictions.csv` (~73 columns, one row per *match × model*),
  plus `prediction_log.csv` and `graded_predictions.csv` (track record).
- Produce `docs/DATA_CONTRACT.md`: the expected column groups and types, which columns map to
  which market, the two models (`model_math` = Poisson/Dixon-Coles/Elo; `model_ml` = LightGBM),
  and a clearly marked **"TO CONFIRM against a real S3 sample"** section.
- **Deliverable:** a documented (provisional) schema the DB design is built from. Commit it.
  When a sample CSV from S3 is available, revisit and lock the exact columns.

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

### Phase 3 — Ingest (S3 CSV → Postgres)
- A job (Celery task or standalone script runnable by cron) that, once per day:
  downloads the latest `latest_predictions.csv` **from the S3 bucket** (boto3), parses it,
  upserts into `matches` / `predictions`, and refreshes `track_record` from the graded files.
  Idempotent (safe to re-run; upsert on natural keys).
- **Source = S3, not GitHub.** Read bucket, region and key/prefix from env
  (`PREDICTIONS_S3_BUCKET`, `AWS_REGION`, `PREDICTIONS_S3_PREFIX`); AWS credentials from env or
  an IAM role — never hard-coded. Support either a fixed `latest_predictions.csv` key or
  picking the newest object by date.
- For local dev without S3 access, allow a `--file <path>` / `INGEST_LOCAL_CSV` fallback so the
  pipeline can be tested against a sample CSV. (A sample will be provided once it's in S3.)
- **Deliverable:** running the job loads a day's predictions into the DB from S3. Log row
  counts. Add a documented command (e.g. `make ingest`). Commit.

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
- Ingest loads a day of predictions from S3 (or a local sample CSV in dev).
- A guest sees only scores; a fresh account sees the full report for 3 days; a Stripe
  test-mode subscriber keeps full access; an expired-trial, non-subscriber is trimmed again.
- `.env.example` is complete; no secrets in git history.
- README explains how to run everything locally.

## Open decisions to confirm with the user (don't block on these — use placeholders)
- Exact prices: monthly / quarterly / yearly amounts (+ currency).
- AZ local payment method (m10 / local bank gateway / USDT) and when to add it — **later**.
- Domain name — not needed for Phases 1–6.
- **S3 bucket details** for ingest: bucket name, region, and key/prefix for
  `latest_predictions.csv` (and the graded files), plus the AWS credentials/role the site uses
  to read. The bot side must upload the CSVs to this bucket (out of scope here). A real sample
  CSV from S3 is needed to lock the exact ~73-column schema — Phase 1 stays provisional until then.
