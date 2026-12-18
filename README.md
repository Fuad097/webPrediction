# Football Predictor — website

A lightweight reader + accounts/subscription layer on top of a separate football
prediction ML pipeline. The bot (a private repo, not touched here) runs daily and writes
its CSV output to an **S3 bucket**; this site reads those CSVs from S3, stores them in
Postgres, and serves access-gated predictions through a FastAPI backend and a React
frontend.

> Scope: Phases 1–6 (a working app in local/dev). Deploy/AWS/monitoring are Phases 7–9
> and intentionally out of scope. The code is kept 12-factor / env-based so those are easy
> later. The schema is reconciled against the **real S3 feed** — see
> [`docs/DATA_CONTRACT.md`](docs/DATA_CONTRACT.md).

## Access model (enforced server-side)

| Level | Sees | Condition |
|-------|------|-----------|
| Guest | predicted **score** only | no account |
| Trial | the **full report** | first 3 days after signup (no card) |
| Subscriber | the **full report** | active paid subscription |
| Expired | score only again | account, trial over, not subscribed |

The API returns a trimmed payload (score market only) to guests/expired users and the
full payload (winner, goals, BTTS, corners, cards, red card, both models, track record)
to trial/subscribed users. The client is never trusted to hide anything.

## Stack

FastAPI · PostgreSQL · SQLAlchemy + Alembic · Celery + Redis (daily ingest) · JWT auth ·
Stripe (behind a provider-agnostic billing layer) · React + Tailwind (Vite).

## Layout

```
backend/     FastAPI app, models, ingest, billing, tests (Python 3.12)
frontend/    React + Tailwind (Vite)
docs/        DATA_CONTRACT.md (provisional schema)
data/        sample_*.csv (committed samples for local dev; real CSVs are git-ignored)
docker-compose.yml   postgres + redis + api + worker + frontend (dev)
Makefile     migrate / ingest / ingest-sample / worker / test
```

## Run it locally

### Option A — docker-compose (everything)

```bash
cp backend/.env.example backend/.env       # fill in secrets; never commit .env
cp frontend/.env.example frontend/.env
docker compose up --build
# API   → http://localhost:8000  (docs at /docs)
# Web   → http://localhost:5173
```

The API container runs `alembic upgrade head` on start. To load a day of predictions
from the committed sample into the running DB:

```bash
docker compose exec api python -m app.ingest.run \
  --file ../data/sample_latest_predictions.csv \
  --graded ../data/sample_graded_predictions.csv
```

### Option B — bare metal

**Requirements:** Python **3.12** (not 3.14/3.15 — `pydantic-core` has no wheels there),
Node 20+. A `.python-version` pins 3.12.

**Backend**

```bash
cd backend
py -3.12 -m venv .venv           # Windows launcher (or: python3.12 -m venv .venv)
. .venv/Scripts/activate         # PowerShell: .venv\Scripts\Activate.ps1
python --version                 # must print 3.12.x
pip install -r requirements.txt
cp .env.example .env             # point POSTGRES_* at your DB (or set DATABASE_URL)

alembic upgrade head             # create the schema
python -m app.ingest.run --file ../data/sample_latest_predictions.csv \
                         --graded ../data/sample_graded_predictions.csv
uvicorn app.main:app --reload    # http://localhost:8000/docs
```

No Postgres handy? Point the app at SQLite for a quick spin:
`DATABASE_URL=sqlite:///./dev.db` (the app derives the async `+aiosqlite` URL itself).

**Frontend**

```bash
cd frontend
npm install
cp .env.example .env             # VITE_API_URL=http://localhost:8000/api
npm run dev                      # http://localhost:5173
```

**Make shortcuts** (from the repo root): `make migrate`, `make ingest-sample`,
`make sample-data`, `make test`, `make worker`.

## Ingest (S3 → Postgres)

`make ingest` (or `python -m app.ingest.run`) downloads `predictions.csv` + `track_record.csv`
from S3 (`s3://<bucket>/<prefix>`), upserts matches + predictions on their natural key (the
`match_id` slug, idempotent), refreshes the per-(model, market) track record, and prints the
row counts. The large `all_predictions.csv` is **not** ingested. For dev, `make ingest-sample`
(or `--file <path>` / `INGEST_LOCAL_CSV`) reads a local CSV instead. Celery beat (`app.worker`)
runs it daily at **21:30 America/Toronto** — ~30 min after the bot's 21:00 run.

Source config (`backend/.env`): `PREDICTIONS_S3_BUCKET`, `AWS_REGION`, `PREDICTIONS_S3_PREFIX`,
`PREDICTIONS_LATEST_KEY` (blank → newest object under the prefix), `PREDICTIONS_GRADED_KEY`,
`PREDICTIONS_MANIFEST_KEY`. AWS credentials come from `AWS_ACCESS_KEY_ID` /
`AWS_SECRET_ACCESS_KEY` (local dev) or an IAM role (deploy) — never committed.

**Manifest skip:** when `manifest.json` is present its per-file `sha256` is compared with the
last run (recorded in `backend/.ingest_state.json`, git-ignored); a file whose sha256 is
unchanged is skipped. Force a full re-ingest with `python -m app.ingest.run --no-manifest`.

## Payments

A `BillingProvider` interface with a `StripeProvider` implementation. Our `subscriptions`
table is the source of truth, updated by `POST /webhooks/stripe` (signature-verified). The
3-day trial is handled app-side at signup (no card); Stripe is only for paid plans. Plan
prices come from env/config — **amounts and currency are an open decision (placeholders +
TODO)**. Never log or commit Stripe secrets.

Stripe test-mode flow: set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and the
`STRIPE_PRICE_*` ids in `backend/.env`; forward webhooks with
`stripe listen --forward-to localhost:8000/api/webhooks/stripe`.

## Tests

```bash
cd backend && python -m pytest -q
```

Covers ingest parsing/idempotency, the access-level trimming (guest/trial/subscriber/
expired), the auth flow, and the billing state sync + webhook access flip.

## Open decisions (tracked, not blocking)

- Exact subscription prices + currency.
- A local AZ payment method (m10 / bank gateway / USDT) — added later as another provider.
- The deploy-time AWS role the site reads S3 with (local dev uses access keys in `.env`).
