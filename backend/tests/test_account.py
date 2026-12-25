"""Account self-service: profile, avatar, freeze/reactivate, delete."""
from __future__ import annotations

import base64

import pytest

from tests.conftest import auth

pytestmark = pytest.mark.asyncio

PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\0" * 64).decode()


async def _signup(client, email="acc@example.com", pw="password123"):
    r = await client.post("/api/auth/register", json={"email": email, "password": pw})
    return r.json()["access_token"]


async def test_profile_and_avatar(client):
    t = await _signup(client)
    assert (await client.post("/api/account/profile", json={"display_name": "  Fuad "}, headers=auth(t))).status_code == 200
    assert (await client.post("/api/account/avatar", json={"data_url": PNG}, headers=auth(t))).status_code == 200
    me = (await client.get("/api/auth/me", headers=auth(t))).json()["user"]
    assert me["display_name"] == "Fuad" and me["avatar"] == PNG
    # a file that is not what it claims is refused
    fake = "data:image/png;base64," + base64.b64encode(b"<script>").decode()
    assert (await client.post("/api/account/avatar", json={"data_url": fake}, headers=auth(t))).status_code == 422
    assert (await client.post("/api/account/avatar/remove", headers=auth(t))).status_code == 200
    assert (await client.get("/api/auth/me", headers=auth(t))).json()["user"]["avatar"] is None


async def test_cancel_without_subscription(client):
    t = await _signup(client, "nosub@example.com")
    r = await client.post("/api/account/subscription/cancel", headers=auth(t))
    assert r.status_code == 400


async def test_freeze_then_reactivate(client):
    t = await _signup(client, "frz@example.com")
    assert (await client.post("/api/account/freeze", json={"password": "nope"}, headers=auth(t))).status_code == 401
    assert (await client.post("/api/account/freeze", json={"password": "password123"}, headers=auth(t))).status_code == 200
    # the old token stops working, login says frozen
    assert (await client.get("/api/auth/me", headers=auth(t))).status_code == 401
    r = await client.post("/api/auth/login", json={"email": "frz@example.com", "password": "password123"})
    assert r.status_code == 403 and r.json()["detail"] == "account_frozen"
    r = await client.post("/api/auth/reactivate", json={"email": "frz@example.com", "password": "password123"})
    assert r.status_code == 200
    assert (await client.get("/api/auth/me", headers=auth(r.json()["access_token"]))).status_code == 200


async def test_delete_account(client):
    t = await _signup(client, "del@example.com")
    bad = await client.post("/api/account/delete", json={"password": "password123", "confirm": "no"}, headers=auth(t))
    assert bad.status_code == 422
    ok = await client.post("/api/account/delete", json={"password": "password123", "confirm": "DELETE"}, headers=auth(t))
    assert ok.status_code == 200
    r = await client.post("/api/auth/login", json={"email": "del@example.com", "password": "password123"})
    assert r.status_code == 401
    # the email is free again
    assert (await client.post("/api/auth/register", json={"email": "del@example.com", "password": "password123"})).status_code == 201
