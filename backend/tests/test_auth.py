"""Phase 4 — auth flow: register, login, me, and token gating."""
from __future__ import annotations

import pytest

from tests.conftest import auth

pytestmark = pytest.mark.asyncio


async def test_register_login_me_flow(client):
    r = await client.post("/api/auth/register",
                          json={"email": "New@Example.com", "password": "password123"})
    assert r.status_code == 201
    token = r.json()["access_token"]

    # Email is normalised to lower case; duplicate registration conflicts.
    dup = await client.post("/api/auth/register",
                            json={"email": "new@example.com", "password": "password123"})
    assert dup.status_code == 409

    login = await client.post("/api/auth/login",
                              json={"email": "new@example.com", "password": "password123"})
    assert login.status_code == 200

    me = await client.get("/api/auth/me", headers=auth(token))
    assert me.status_code == 200
    body = me.json()
    assert body["user"]["email"] == "new@example.com"
    # Fresh account => free tier, no trial, no full access, no subscription.
    assert body["access_level"] == "free"
    assert body["tier"] == "free"
    assert body["is_full_access"] is False
    assert body["trial_active"] is False
    assert body["subscription_status"] is None


async def test_login_wrong_password(client):
    await client.post("/api/auth/register",
                      json={"email": "a@b.com", "password": "password123"})
    r = await client.post("/api/auth/login",
                          json={"email": "a@b.com", "password": "wrongpass123"})
    assert r.status_code == 401


async def test_me_requires_auth(client):
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (await client.get("/api/auth/me", headers=auth("garbage.token"))).status_code == 401


async def test_short_password_rejected(client):
    r = await client.post("/api/auth/register", json={"email": "x@y.com", "password": "short"})
    assert r.status_code == 422
