"""Celery app + scheduled ingest task.

The website's only background job (for Phases 1-6) is the daily CSV ingest. Celery
beat triggers `ingest_daily` once a day, a little after the bot's 21:00 Toronto run,
so fresh predictions land in Postgres without a human. The same work is runnable by
hand via `python -m app.ingest.run` (and `make ingest`), so Celery is a convenience,
not a hard dependency.
"""
from __future__ import annotations

import logging

from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

log = logging.getLogger("worker")

celery_app = Celery(
    "football_predictor",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)
celery_app.conf.update(
    task_track_started=True,
    task_time_limit=60 * 30,          # 30 min hard cap for a daily ingest
    timezone="America/Toronto",       # align the schedule with the bot's run time
    enable_utc=True,
)

# Run ~30 min after the bot's 21:00 America/Toronto run, giving it time to upload to S3.
# crontab() is evaluated in celery_app.conf.timezone (America/Toronto), so this is 21:30
# local year-round (DST handled by the tz database).
celery_app.conf.beat_schedule = {
    "ingest-daily": {
        "task": "app.worker.ingest_daily",
        "schedule": crontab(hour=21, minute=30),
    }
}


@celery_app.task(name="app.worker.ingest_daily")
def ingest_daily() -> dict:
    """Celery task: run the S3 -> Postgres ingest and return the row counts."""
    # Imported here so merely importing the Celery app never pulls in pandas/boto3.
    from app.ingest.run import run_ingest

    result = run_ingest()
    log.info("ingest_daily finished: %s", result.summary())
    return {
        "matches_created": result.matches_created,
        "matches_updated": result.matches_updated,
        "predictions_created": result.predictions_created,
        "predictions_updated": result.predictions_updated,
        "track_record_rows": result.track_record_rows,
        "skipped_rows": result.skipped_rows,
    }
