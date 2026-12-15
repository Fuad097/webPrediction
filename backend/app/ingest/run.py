"""CLI entrypoint for the daily ingest — `python -m app.ingest.run`.

Runnable by cron or by the Celery beat task (app.worker). It loads the latest
predictions (S3 by default, or a local `--file` for dev), upserts them, and refreshes
the track record from the graded file when one is available. Row counts are logged.

Examples
--------
    python -m app.ingest.run                         # from S3 (uses env config)
    python -m app.ingest.run --file data/sample_latest_predictions.csv
    python -m app.ingest.run --file data/sample_latest_predictions.csv \\
                             --graded data/sample_graded_predictions.csv
"""
from __future__ import annotations

import argparse
import logging
import sys

from app.core.db import get_sync_sessionmaker
from app.ingest import source
from app.ingest.loader import IngestResult, refresh_track_record, upsert_predictions

log = logging.getLogger("ingest")


def run_ingest(file: str | None = None, graded: str | None = None) -> IngestResult:
    """Load predictions (+ track record) into the DB. Returns counts."""
    loaded = source.load_predictions(file=file)
    log.info("ingesting predictions from %s", loaded.origin)

    Session = get_sync_sessionmaker()
    with Session() as session:
        result = upsert_predictions(session, loaded.df)

        graded_loaded = source.load_graded(file=graded)
        if graded_loaded is not None:
            log.info("refreshing track record from %s", graded_loaded.origin)
            result.track_record_rows = refresh_track_record(session, graded_loaded.df)
        else:
            log.info("no graded file available — skipping track-record refresh")

    log.info("ingest complete: %s", result.summary())
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Ingest prediction CSVs into Postgres.")
    parser.add_argument(
        "--file",
        help="Local predictions CSV (dev). Defaults to S3 / INGEST_LOCAL_CSV.",
    )
    parser.add_argument(
        "--graded",
        help="Local graded CSV for the track record. Optional.",
    )
    parser.add_argument(
        "--log-level", default="INFO", help="Logging level (default INFO)."
    )
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=args.log_level.upper(),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )

    try:
        run_ingest(file=args.file, graded=args.graded)
    except Exception:  # noqa: BLE001 — top-level CLI boundary: log and signal failure
        log.exception("ingest failed")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
