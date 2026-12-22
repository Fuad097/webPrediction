"""Where prediction CSVs come from: S3 (primary) or a local file (dev fallback).

Source selection (DATA_CONTRACT §1, BUILD_PROMPT Phase 3):
  * an explicit local path (CLI `--file` / `INGEST_LOCAL_CSV`) wins — for dev/tests,
  * otherwise S3: a fixed key (`PREDICTIONS_LATEST_KEY`) under an optional prefix,
    or, when that key is blank, the NEWEST object under the prefix (by LastModified).

AWS credentials are never read here directly — boto3 resolves them from the
environment / IAM role as usual. Nothing in this module logs secrets.
"""
from __future__ import annotations

import io
import json
import logging
import os
from dataclasses import dataclass

import pandas as pd

from app.core.config import settings

log = logging.getLogger("ingest.source")


def with_prefix(key: str) -> str:
    """Prepend the configured S3 prefix to a bare object key."""
    prefix = settings.predictions_s3_prefix or ""
    return f"{prefix}{key}" if prefix else key


@dataclass(frozen=True)
class LoadedCsv:
    """A parsed CSV plus where it came from (for logging / provenance)."""

    df: pd.DataFrame
    origin: str


def _read_csv_bytes(data: bytes, origin: str) -> LoadedCsv:
    df = pd.read_csv(io.BytesIO(data))
    log.info("read %d rows x %d cols from %s", len(df), len(df.columns), origin)
    return LoadedCsv(df=df, origin=origin)


def read_local(path: str) -> LoadedCsv:
    df = pd.read_csv(path)
    log.info("read %d rows x %d cols from local file %s", len(df), len(df.columns), path)
    return LoadedCsv(df=df, origin=f"file://{path}")


def _s3_client():
    import boto3  # imported lazily so tests/dev without boto3 config still import

    kwargs: dict[str, str] = {}
    if settings.aws_region:
        kwargs["region_name"] = settings.aws_region
    # Explicit creds only for long-term keys (dev/local). On Lambda or any
    # assumed-role environment the runtime also injects AWS_SESSION_TOKEN, and the
    # three temporary credentials must be used together; passing just the id+secret
    # drops the token and AWS rejects it as InvalidAccessKeyId. When a session token
    # is present we defer entirely to boto3's default chain (which uses all three and
    # auto-refreshes).
    if (
        settings.aws_access_key_id
        and settings.aws_secret_access_key
        and not os.getenv("AWS_SESSION_TOKEN")
    ):
        kwargs["aws_access_key_id"] = settings.aws_access_key_id
        kwargs["aws_secret_access_key"] = settings.aws_secret_access_key
    return boto3.client("s3", **kwargs)


def _newest_key(client, bucket: str, prefix: str) -> str:
    """Newest object under `prefix` by LastModified (ignores 0-byte 'folder' keys)."""
    paginator = client.get_paginator("list_objects_v2")
    newest = None
    for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
        for obj in page.get("Contents", []):
            if obj["Key"].endswith("/") or obj["Size"] == 0:
                continue
            if newest is None or obj["LastModified"] > newest["LastModified"]:
                newest = obj
    if newest is None:
        raise FileNotFoundError(
            f"no objects found in s3://{bucket}/{prefix} to pick the newest from"
        )
    return newest["Key"]


def read_s3(key: str | None = None) -> LoadedCsv:
    """Download a CSV from the configured bucket. `key` overrides the default key."""
    bucket = settings.predictions_s3_bucket
    if not bucket:
        raise RuntimeError(
            "PREDICTIONS_S3_BUCKET is not set — set it, or pass a local --file / "
            "INGEST_LOCAL_CSV for dev."
        )
    prefix = settings.predictions_s3_prefix or ""
    client = _s3_client()

    resolved = key or settings.predictions_latest_key
    if resolved:
        obj_key = with_prefix(resolved)
    else:
        # No fixed key: pick the newest object under the prefix.
        obj_key = _newest_key(client, bucket, prefix)

    log.info("downloading s3://%s/%s", bucket, obj_key)
    resp = client.get_object(Bucket=bucket, Key=obj_key)
    return _read_csv_bytes(resp["Body"].read(), f"s3://{bucket}/{obj_key}")


def load_predictions(file: str | None = None) -> LoadedCsv:
    """Resolve + load `latest_predictions.csv` from the best available source."""
    local = file or settings.ingest_local_csv
    if local:
        return read_local(local)
    return read_s3()


def load_graded(file: str | None = None) -> LoadedCsv | None:
    """Load `graded_predictions.csv` if a source is configured, else None."""
    if file:
        return read_local(file)
    if settings.ingest_local_csv:
        # In local mode the graded file is optional and sits beside the main one.
        import os

        guess = os.path.join(
            os.path.dirname(settings.ingest_local_csv) or ".",
            "sample_graded_predictions.csv",
        )
        if os.path.exists(guess):
            return read_local(guess)
        return None
    if settings.predictions_s3_bucket and settings.predictions_graded_key:
        try:
            return read_s3(settings.predictions_graded_key)
        except FileNotFoundError:
            log.warning("graded file not found in S3; skipping track-record refresh")
            return None
    return None


def read_manifest() -> dict[str, str] | None:
    """Return `{s3_key: sha256}` from the bucket's manifest, or None if unavailable.

    The bot writes a `manifest.json` listing every output file with its sha256. We use it
    to skip re-ingesting a file whose sha256 has not changed since the last run. Any
    problem (no manifest, bad JSON, no creds) degrades gracefully to "no skipping".
    """
    bucket = settings.predictions_s3_bucket
    if not bucket or not settings.predictions_manifest_key:
        return None
    key = with_prefix(settings.predictions_manifest_key)
    try:
        resp = _s3_client().get_object(Bucket=bucket, Key=key)
        data = json.loads(resp["Body"].read())
    except Exception as exc:  # noqa: BLE001 — manifest is an optimisation, never fatal
        log.info("no usable manifest at s3://%s/%s (%s); ingesting all files", bucket, key, exc)
        return None
    out = {
        f["key"]: f["sha256"]
        for f in data.get("files", [])
        if f.get("key") and f.get("sha256")
    }
    if out:
        log.info("manifest %s lists %d files with sha256", key, len(out))
    return out or None
