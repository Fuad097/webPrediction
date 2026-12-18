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
import json
import logging
import sys

from app.core.config import settings
from app.core.db import get_sync_sessionmaker
from app.ingest import source
from app.ingest.loader import IngestResult, refresh_track_record, upsert_predictions

log = logging.getLogger("ingest")


# --- manifest-driven skip state ----------------------------------------------
def _load_state(path: str) -> dict[str, str]:
    """Read `{s3_key: sha256}` of the last successful ingest (empty on any problem)."""
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
        shas = data.get("sha256", {}) if isinstance(data, dict) else {}
        return {str(k): str(v) for k, v in shas.items()}
    except (OSError, json.JSONDecodeError):
        return {}


def _save_state(path: str, shas: dict[str, str]) -> None:
    try:
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"sha256": shas}, fh, indent=2, sort_keys=True)
    except OSError as exc:  # best-effort: a missing skip just re-ingests next time
        log.warning("could not write ingest state %s (%s)", path, exc)


def _unchanged(manifest: dict[str, str] | None, state: dict[str, str], key: str | None) -> bool:
    """True when the manifest has this key and its sha256 matches the last run."""
    return bool(manifest and key and key in manifest and manifest[key] == state.get(key))


def run_ingest(
    file: str | None = None,
    graded: str | None = None,
    use_manifest: bool = True,
) -> IngestResult:
    """Load predictions (+ track record) into the DB. Returns counts.

    In S3 mode, if a `manifest.json` is present its per-file sha256 is compared with the
    last successful run (recorded in `settings.ingest_state_file`); files whose sha256 is
    unchanged are skipped. Pass `use_manifest=False` to force a full re-ingest.
    """
    s3_mode = not (file or settings.ingest_local_csv)
    manifest = source.read_manifest() if (s3_mode and use_manifest) else None
    state = _load_state(settings.ingest_state_file) if manifest else {}
    new_state = dict(state)

    pred_key = (
        source.with_prefix(settings.predictions_latest_key)
        if s3_mode and settings.predictions_latest_key
        else None
    )
    graded_key = (
        source.with_prefix(settings.predictions_graded_key)
        if s3_mode and settings.predictions_graded_key
        else None
    )

    Session = get_sync_sessionmaker()
    with Session() as session:
        # --- predictions -> matches + predictions ---
        if _unchanged(manifest, state, pred_key):
            log.info("predictions unchanged (sha256 match) — skipping %s", pred_key)
            result = IngestResult()
            result.warnings.append(f"predictions skipped (sha256 unchanged: {pred_key})")
        else:
            loaded = source.load_predictions(file=file)
            log.info("ingesting predictions from %s", loaded.origin)
            result = upsert_predictions(session, loaded.df)
            if manifest and pred_key in manifest:
                new_state[pred_key] = manifest[pred_key]

        # --- graded -> track record ---
        if _unchanged(manifest, state, graded_key):
            log.info("track_record unchanged (sha256 match) — skipping %s", graded_key)
            result.warnings.append(f"track_record skipped (sha256 unchanged: {graded_key})")
        else:
            graded_loaded = source.load_graded(file=graded)
            if graded_loaded is not None:
                log.info("refreshing track record from %s", graded_loaded.origin)
                result.track_record_rows = refresh_track_record(session, graded_loaded.df)
                if manifest and graded_key in manifest:
                    new_state[graded_key] = manifest[graded_key]
            else:
                log.info("no graded file available — skipping track-record refresh")

    if manifest and new_state != state:
        _save_state(settings.ingest_state_file, new_state)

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
        "--no-manifest",
        action="store_true",
        help="Ignore the S3 manifest and force a full re-ingest (no sha256 skipping).",
    )
    parser.add_argument(
        "--log-level", default="INFO", help="Logging level (default INFO)."
    )
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=args.log_level.upper(),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
        stream=sys.stderr,
    )

    try:
        result = run_ingest(
            file=args.file, graded=args.graded, use_manifest=not args.no_manifest
        )
    except Exception:  # noqa: BLE001 — top-level CLI boundary: log and signal failure
        log.exception("ingest failed")
        return 1

    # Row counts to stdout (logs go to stderr), so callers/cron capture them cleanly.
    print("ingest OK")
    print(f"  matches:      +{result.matches_created} created / "
          f"~{result.matches_updated} updated")
    print(f"  predictions:  +{result.predictions_created} created / "
          f"~{result.predictions_updated} updated")
    print(f"  track_record: {result.track_record_rows} (model×market) rows")
    print(f"  skipped rows: {result.skipped_rows}")
    for w in result.warnings:
        print(f"  note: {w}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
