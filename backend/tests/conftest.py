"""Async test harness: in-memory SQLite + seeded data + httpx client.

The app's get_db dependency is overridden to use an aiosqlite in-memory engine (a
StaticPool so the one in-memory DB is shared across connections). Seed data covers all
four access levels so the trimming tests exercise the real request path end to end.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (populate metadata)
from app.core.db import Base, get_db
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.enums import SubscriptionStatus
from app.models.match import Match
from app.models.prediction import Prediction
from app.models.subscription import Subscription
from app.models.track_record import TrackRecord
from app.models.user import User

TODAY = date.today()


@pytest_asyncio.fixture()
async def sessionmaker_():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    await engine.dispose()


@pytest_asyncio.fixture()
async def seed(sessionmaker_):
    """Insert a match (both models), track record, and one user per access level."""
    now = datetime.now(tz=timezone.utc)
    async with sessionmaker_() as s:
        match = Match(
            fixture_id="9001", league="Premier League", country="England",
            home_team="Arsenal", away_team="Chelsea", match_date=TODAY,
            kickoff_utc=now, status="scheduled",
        )
        s.add(match)
        await s.flush()
        for model in ("math", "ml"):
            s.add(Prediction(
                match_id=match.id, model=model,
                most_likely_score="1-1", most_likely_score_prob=0.14,
                pred_home_goals=1.3, pred_away_goals=1.1,
                prob_home_win=0.45, prob_draw=0.30, prob_away_win=0.25, pred_1x2="1",
                over_under={"2.5": {"over": 0.55, "under": 0.45}},
                prob_btts_yes=0.6, prob_btts_no=0.4,
                pred_corners=10.2, corners_over={"9.5": 0.5},
                pred_cards=4.1, cards_over={"3.5": 0.55},
                prob_red_card=0.07, confidence=0.72,
            ))
        s.add(TrackRecord(model="math", market="1x2", graded_count=100, correct_count=52, accuracy=0.52))

        trial_user = User(email="trial@test.com", password_hash=hash_password("password123"),
                          trial_start=now)
        expired_user = User(email="expired@test.com", password_hash=hash_password("password123"),
                            trial_start=now - timedelta(days=10))
        sub_user = User(email="sub@test.com", password_hash=hash_password("password123"),
                        trial_start=now - timedelta(days=10))
        s.add_all([trial_user, expired_user, sub_user])
        await s.flush()
        s.add(Subscription(
            user_id=sub_user.id, provider="stripe", plan="monthly",
            status=SubscriptionStatus.ACTIVE.value,
            current_period_end=now + timedelta(days=30),
            stripe_customer_id="cus_test", stripe_subscription_id="sub_test",
        ))
        await s.commit()
        return {
            "match_id": match.id,
            "date": TODAY.isoformat(),
            "trial_token": create_access_token(trial_user.id),
            "expired_token": create_access_token(expired_user.id),
            "sub_token": create_access_token(sub_user.id),
        }


@pytest_asyncio.fixture()
async def client(sessionmaker_):
    async def _override_get_db():
        async with sessionmaker_() as s:
            yield s

    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
