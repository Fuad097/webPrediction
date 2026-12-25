"""/api/live and /api/leagues read the bot's JSON files from S3 (stubbed here)."""
from __future__ import annotations

import io
import json
from datetime import datetime, timedelta, timezone

import pytest

from app.core.config import settings
from app.services import feed

pytestmark = pytest.mark.asyncio

NOW = datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat().replace("+00:00", "Z")


LIVE = {
    "schema": 1,
    "generated_at": _iso(NOW),
    "poll_seconds": 120,
    "fixtures": [
        {   # fresh: kept
            "id": 1584502, "league": {"id": 203, "name": "Süper Lig", "round": "Regular Season - 16"},
            "match_state": "live", "status_short": "1H", "status_long": "First Half", "minute": 30,
            "home": {"id": 3579, "name": "Amed", "logo": "https://media.api-sports.io/football/teams/3579.png"},
            "away": {"id": 994, "name": "Göztepe", "logo": "https://media.api-sports.io/football/teams/994.png"},
            "goals": {"home": 3, "away": 0}, "updated_at": _iso(NOW - timedelta(minutes=2)),
        },
        {   # stale: the bot stopped refreshing it days ago -> dropped
            "id": 1548583, "league": {"id": 210, "name": "HNL"}, "match_state": "live", "minute": 31,
            "home": {"id": 1016, "name": "Istra 1961"}, "away": {"id": 616, "name": "NK Osijek"},
            "goals": {"home": 0, "away": 0}, "updated_at": _iso(NOW - timedelta(days=5)),
        },
    ],
}

WEEK = {
    "matches": [
        {"league": {"id": "aze_premier_league", "name": "Azerbaijan Premier League", "country": "Azerbaijan",
                    "type": "domestic_league", "tier": 1}, "experimental": True},
        {"league": {"id": "eng_premier_league", "name": "Premier League", "country": "England",
                    "type": "domestic_league", "tier": 1}, "experimental": False},
    ]
}


class _FakeS3:
    def __init__(self, files):
        self.files = files

    def get_object(self, Bucket, Key):
        name = Key.rsplit("/", 1)[-1]
        if name not in self.files:
            raise KeyError(Key)
        return {"Body": io.BytesIO(json.dumps(self.files[name]).encode())}


@pytest.fixture(autouse=True)
def _s3(monkeypatch):
    monkeypatch.setattr(settings, "predictions_s3_bucket", "test-bucket")
    monkeypatch.setattr(feed, "_s3_client", lambda: _FakeS3({"live.json": LIVE, "predictions.json": WEEK}))
    feed._CACHE.clear()
    yield
    feed._CACHE.clear()


async def test_live_keeps_fresh_and_drops_stale(client):
    r = await client.get("/api/live")
    assert r.status_code == 200
    body = r.json()
    assert body["available"] is True
    assert body["poll_seconds"] == 120
    ids = [f["api_fixture_id"] for f in body["fixtures"]]
    assert ids == ["1584502"]
    f = body["fixtures"][0]
    assert f["minute"] == 30 and f["home_score"] == 3 and f["away_score"] == 0
    assert f["home"]["logo"].endswith("/3579.png")


async def test_live_unavailable_without_bucket(client, monkeypatch):
    monkeypatch.setattr(settings, "predictions_s3_bucket", "")
    feed._CACHE.clear()
    body = (await client.get("/api/live")).json()
    assert body["available"] is False and body["fixtures"] == []


async def test_leagues_directory(client):
    body = (await client.get("/api/leagues")).json()
    aze = body["leagues"]["aze_premier_league"]
    assert aze["name"] == "Azerbaijan Premier League"
    assert aze["country"] == "Azerbaijan"
    assert aze["experimental"] is True
    assert body["leagues"]["eng_premier_league"]["experimental"] is False


async def test_match_carries_api_fixture_id(client, seed):
    body = (await client.get("/api/predictions", params={"date": seed["date"]})).json()
    assert "api_fixture_id" in body["matches"][0]


def test_score_never_sent_before_kickoff():
    from datetime import datetime, timedelta, timezone
    from types import SimpleNamespace

    from app.schemas.prediction import _real_score
    from app.core.match_status import derive_status

    future = datetime.now(timezone.utc) + timedelta(days=1)
    past = datetime.now(timezone.utc) - timedelta(days=1)
    m = SimpleNamespace(home_score=2, away_score=1, kickoff_utc=future, match_date=None)
    assert _real_score(m, derive_status(future)) == (None, None)
    m.kickoff_utc = past
    assert _real_score(m, derive_status(past)) == (2, 1)
    half = SimpleNamespace(home_score=2, away_score=None)
    assert _real_score(half, "finished") == (None, None)
