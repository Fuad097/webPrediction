"""Server-side access trimming — 3 tiers (guest / free / pro).

PreSport access table: guest sees 1X2 only; a registered, non-Pro account (free) adds
BTTS + Over/Under 2.5; subscribed users (pro) see every market,
including the exact score. Enforced on the response, never trusted to the client.
"""
from __future__ import annotations

import pytest

from tests.conftest import auth

pytestmark = pytest.mark.asyncio

# 1X2 — visible to everyone, guests included.
GUEST_FIELDS = ["prob_home_win", "prob_draw", "prob_away_win", "pred_1x2"]
# Added for a registered free account.
FREE_FIELDS = ["prob_btts_yes", "prob_btts_no", "over_under"]
# Pro-only, including the exact score (NEVER sent to guest/free).
PRO_FIELDS = [
    "most_likely_score", "pred_home_goals", "pred_away_goals",
    "pred_corners", "pred_cards", "prob_red_card",
]


def _first_pred(payload: dict) -> dict:
    assert payload["matches"], "expected at least one match"
    return payload["matches"][0]["predictions"][0]


async def test_guest_sees_1x2_only(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]})
    assert r.status_code == 200
    body = r.json()
    assert body["access_level"] == "guest"
    assert body["is_full_access"] is False
    pred = _first_pred(body)
    # 1X2 is open to guests...
    for f in GUEST_FIELDS:
        assert pred[f] is not None, f
    # ...but BTTS/OU and every Pro market (exact score included) are withheld.
    for f in FREE_FIELDS + PRO_FIELDS:
        assert pred[f] is None, f
    assert pred["locked"] is True
    assert "winner_1x2" in pred["visible_markets"]
    assert "score" in pred["locked_markets"]


async def test_free_account_is_free_tier(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["expired_token"]))
    body = r.json()
    assert body["access_level"] == "free"
    assert body["is_full_access"] is False
    pred = _first_pred(body)
    # Free adds BTTS + Over/Under 2.5 on top of 1X2...
    for f in GUEST_FIELDS + FREE_FIELDS:
        assert pred[f] is not None, f
    # ...but the exact score and the rest stay Pro-only.
    for f in PRO_FIELDS:
        assert pred[f] is None, f
    assert pred["locked"] is True
    assert "btts" in pred["visible_markets"]
    assert "score" in pred["locked_markets"]


async def test_new_account_does_not_get_full_report(client, seed):
    """Default (TRIAL_DAYS=0): a just-registered account is free, never Pro."""
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["trial_token"]))
    body = r.json()
    assert body["access_level"] == "free"
    pred = _first_pred(body)
    for f in PRO_FIELDS:
        assert pred[f] is None, f


async def test_optional_trial_gives_full_report(client, seed, monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, "trial_days", 3)
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["trial_token"]))
    body = r.json()
    assert body["access_level"] == "pro"
    assert body["is_full_access"] is True
    pred = _first_pred(body)
    for f in GUEST_FIELDS + FREE_FIELDS + PRO_FIELDS:
        assert pred[f] is not None, f
    assert pred["most_likely_score"] == "1-1"
    assert pred["over_under"] == {"2.5": {"over": 0.55, "under": 0.45}}
    assert pred["locked"] is False
    assert pred["locked_markets"] == []


async def test_subscriber_sees_full_report(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["sub_token"]))
    body = r.json()
    assert body["access_level"] == "pro"
    assert body["is_full_access"] is True
    pred = _first_pred(body)
    for f in GUEST_FIELDS + FREE_FIELDS + PRO_FIELDS:
        assert pred[f] is not None, f


async def test_prediction_dates_lists_match_days(client, seed):
    r = await client.get("/api/predictions/dates")
    assert r.status_code == 200
    assert r.json() == [seed["date"]]


async def test_match_detail_respects_access(client, seed):
    mid = seed["match_id"]
    # Guest sees 1X2 but not the Pro-only exact score.
    guest = (await client.get(f"/api/match/{mid}")).json()
    assert guest["predictions"][0]["prob_home_win"] is not None
    assert guest["predictions"][0]["most_likely_score"] is None

    free = (await client.get(f"/api/match/{mid}", headers=auth(seed["trial_token"]))).json()
    assert free["predictions"][0]["most_likely_score"] is None
    full = (await client.get(f"/api/match/{mid}", headers=auth(seed["sub_token"]))).json()
    assert full["predictions"][0]["most_likely_score"] is not None


async def test_match_not_found(client, seed):
    r = await client.get("/api/match/999999")
    assert r.status_code == 404


async def test_track_record_is_public(client, seed):
    r = await client.get("/api/track-record")
    assert r.status_code == 200
    rows = r.json()
    assert any(row["market"] == "1x2" and row["accuracy"] == 0.52 for row in rows)
