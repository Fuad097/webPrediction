"""Phase 4 — server-side access trimming (guest vs trial vs subscriber vs expired).

The core promise: guests and expired-trial users see ONLY the score; trial-active and
subscribed users see every market. Enforced on the response, never trusted to the client.
"""
from __future__ import annotations

import pytest

from tests.conftest import auth

pytestmark = pytest.mark.asyncio

# Fields that must be present for everyone (the score market).
SCORE_FIELDS = ["most_likely_score", "pred_home_goals", "pred_away_goals"]
# Fields that must be withheld (None) from trimmed users.
GATED_FIELDS = ["prob_home_win", "over_under", "prob_btts_yes", "pred_corners", "prob_red_card"]


def _first_pred(payload: dict) -> dict:
    assert payload["matches"], "expected at least one match"
    return payload["matches"][0]["predictions"][0]


async def test_guest_sees_score_only(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]})
    assert r.status_code == 200
    body = r.json()
    assert body["access_level"] == "guest"
    assert body["is_full_access"] is False
    pred = _first_pred(body)
    assert pred["most_likely_score"] == "1-1"
    for f in SCORE_FIELDS:
        assert pred[f] is not None
    for f in GATED_FIELDS:
        assert pred[f] is None
    assert pred["locked"] is True
    assert "winner_1x2" in pred["locked_markets"]


async def test_expired_trial_is_trimmed_like_guest(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["expired_token"]))
    body = r.json()
    assert body["access_level"] == "expired"
    assert body["is_full_access"] is False
    pred = _first_pred(body)
    for f in GATED_FIELDS:
        assert pred[f] is None
    assert pred["locked"] is True


async def test_trial_user_sees_full_report(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["trial_token"]))
    body = r.json()
    assert body["access_level"] == "trial"
    assert body["is_full_access"] is True
    pred = _first_pred(body)
    for f in GATED_FIELDS:
        assert pred[f] is not None
    assert pred["over_under"] == {"2.5": {"over": 0.55, "under": 0.45}}
    assert pred["locked"] is False


async def test_subscriber_sees_full_report(client, seed):
    r = await client.get("/api/predictions", params={"date": seed["date"]},
                         headers=auth(seed["sub_token"]))
    body = r.json()
    assert body["access_level"] == "subscriber"
    assert body["is_full_access"] is True
    pred = _first_pred(body)
    for f in GATED_FIELDS:
        assert pred[f] is not None


async def test_prediction_dates_lists_match_days(client, seed):
    r = await client.get("/api/predictions/dates")
    assert r.status_code == 200
    assert r.json() == [seed["date"]]


async def test_match_detail_respects_access(client, seed):
    mid = seed["match_id"]
    guest = (await client.get(f"/api/match/{mid}")).json()
    assert guest["predictions"][0]["prob_home_win"] is None

    full = (await client.get(f"/api/match/{mid}", headers=auth(seed["trial_token"]))).json()
    assert full["predictions"][0]["prob_home_win"] is not None


async def test_match_not_found(client, seed):
    r = await client.get("/api/match/999999")
    assert r.status_code == 404


async def test_track_record_is_public(client, seed):
    r = await client.get("/api/track-record")
    assert r.status_code == 200
    rows = r.json()
    assert any(row["market"] == "1x2" and row["accuracy"] == 0.52 for row in rows)
