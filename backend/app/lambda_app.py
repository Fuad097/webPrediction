"""AWS Lambda entrypoints (container image).

One image, three handlers — pick the one a given Lambda runs via its image CMD:

- ``app.lambda_app.handler``         — the FastAPI app behind a Function URL / API Gateway (Mangum).
- ``app.lambda_app.ingest_handler``  — the daily ingest, triggered by an EventBridge schedule.
- ``app.lambda_app.migrate_handler`` — one-off ``alembic upgrade head`` (invoke manually after a
  schema change; the webprediction DB is already at head from the earlier deploy, so this is
  only needed when new migrations are added).

S3 credentials are resolved by boto3 from the Lambda execution role, so leave
AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY unset in the Lambda environment.
"""
from __future__ import annotations

import logging
import os

logging.getLogger().setLevel(logging.INFO)

# --- API (ASGI via Mangum) ---------------------------------------------------
from mangum import Mangum  # noqa: E402
from app.main import app  # noqa: E402

# lifespan off: the app has no startup/shutdown events; the async engine is created at
# import time, which suits Lambda's per-container reuse.
handler = Mangum(app, lifespan="off")


# --- Daily ingest (EventBridge schedule) -------------------------------------
def ingest_handler(event, context):  # noqa: ANN001, ANN201
    """Run the S3 -> RDS ingest once. Returns the row-count summary.

    A test event of ``{"action": "migrate"}`` runs the database migrations instead, so a
    schema change can be applied from the Lambda console's Test tab.
    """
    if isinstance(event, dict) and event.get("action") == "migrate":
        return migrate_handler(event, context)
    from app.ingest.run import run_ingest

    result = run_ingest()
    summary = result.summary()
    logging.info("ingest complete: %s", summary)
    return {"ok": True, "summary": summary}


# --- One-off migration -------------------------------------------------------
def migrate_handler(event, context):  # noqa: ANN001, ANN201
    """Apply Alembic migrations up to head. Safe to run repeatedly (no-op when current)."""
    from alembic import command
    from alembic.config import Config

    root = os.environ.get("LAMBDA_TASK_ROOT", ".")
    cfg = Config(os.path.join(root, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(root, "alembic"))
    command.upgrade(cfg, "head")
    return {"ok": True, "migrated": "head"}
