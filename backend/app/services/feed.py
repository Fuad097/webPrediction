"""Small JSON files the prediction bot publishes next to its CSVs (S3 `latest/`).

`live.json`        — live scores, minute and team logos, refreshed every poll_seconds.
`predictions.json` — the week's predictions; we read only league names/flags from it.

Read through the same S3 client as the ingest (IAM role on Lambda), cached in memory
for a short time so every page view does not become an S3 request.
"""
from __future__ import annotations

import gzip
import json
import logging
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from app.core.config import settings
from app.ingest.source import _s3_client, with_prefix

log = logging.getLogger("feed")

_CACHE: dict[str, tuple[float, Any]] = {}


def _read_json(key: str, ttl: float) -> Any | None:
    """Fetch s3://<bucket>/<prefix><key> as JSON, cached for `ttl` seconds. None if unavailable."""
    now = time.monotonic()
    hit = _CACHE.get(key)
    if hit and now - hit[0] < ttl:
        return hit[1]
    bucket = settings.predictions_s3_bucket
    if not bucket:
        return None
    try:
        body = _s3_client().get_object(Bucket=bucket, Key=with_prefix(key))["Body"].read()
        if body[:2] == b"\x1f\x8b":
            body = gzip.decompress(body)
        data = json.loads(body)
    except Exception as exc:  # network, permissions, missing file, bad JSON
        log.warning("could not read %s: %s", key, exc)
        # Serve the last good copy rather than nothing, if we have one.
        return hit[1] if hit else None
    _CACHE[key] = (now, data)
    return data


def _parse_ts(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def live_snapshot(now: datetime | None = None) -> dict[str, Any]:
    """Live fixtures keyed by API fixture id.

    A fixture whose own `updated_at` is older than STALE_AFTER is dropped: the bot has
    stopped refreshing it, so its "live, 30th minute" is no longer true.
    """
    data = _read_json(settings.live_json_key, ttl=settings.live_cache_seconds)
    if not isinstance(data, dict):
        return {"available": False, "generated_at": None, "poll_seconds": 120, "fixtures": []}
    now = now or datetime.now(timezone.utc)
    stale_after = timedelta(minutes=settings.live_stale_minutes)
    out = []
    for f in data.get("fixtures") or []:
        if not isinstance(f, dict) or f.get("id") is None:
            continue
        updated = _parse_ts(f.get("updated_at"))
        if updated is None or now - updated > stale_after:
            continue
        home = f.get("home") or {}
        away = f.get("away") or {}
        goals = f.get("goals") or {}
        league = f.get("league") or {}
        out.append(
            {
                "api_fixture_id": str(f["id"]),
                "match_state": f.get("match_state"),
                "status_short": f.get("status_short"),
                "status_long": f.get("status_long"),
                "minute": f.get("minute"),
                "home_score": goals.get("home"),
                "away_score": goals.get("away"),
                "home": {"id": home.get("id"), "name": home.get("name"), "logo": home.get("logo")},
                "away": {"id": away.get("id"), "name": away.get("name"), "logo": away.get("logo")},
                "league": {"id": league.get("id"), "name": league.get("name"), "round": league.get("round")},
                "updated_at": f.get("updated_at"),
            }
        )
    return {
        "available": True,
        "generated_at": data.get("generated_at"),
        "poll_seconds": int(data.get("poll_seconds") or 120),
        "fixtures": out,
    }


def league_directory() -> dict[str, dict[str, Any]]:
    """{league slug: {name, country, type, tier, experimental}} from predictions.json."""
    data = _read_json(settings.predictions_json_key, ttl=settings.meta_cache_seconds)
    leagues: dict[str, dict[str, Any]] = {}
    if not isinstance(data, dict):
        return leagues
    for m in data.get("matches") or []:
        lg = (m or {}).get("league") or {}
        slug = lg.get("id")
        if not slug:
            continue
        entry = leagues.setdefault(
            slug,
            {
                "name": lg.get("name"),
                "country": lg.get("country"),
                "type": lg.get("type"),
                "tier": lg.get("tier"),
                "experimental": False,
            },
        )
        if m.get("experimental"):
            entry["experimental"] = True
    return leagues
