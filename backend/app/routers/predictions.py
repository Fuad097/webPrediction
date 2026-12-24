"""Predictions router — list by date and single match, trimmed by access tier.

The access context resolves one tier per request (guest -> 1X2; free -> + BTTS,
Over/Under 2.5; pro -> everything); the MatchOut/PredictionOut serializers fill only
that tier's markets and leave the rest None. No endpoint here requires auth — guests
get the guest-tier payload.
"""
from __future__ import annotations

from datetime import date as date_

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.db import get_db
from app.core.deps import get_access_context
from app.models.match import Match
from app.schemas.prediction import MatchOut, PredictionsResponse
from app.services.access import AccessContext

router = APIRouter(tags=["predictions"])


@router.get("/predictions", response_model=PredictionsResponse)
async def list_predictions(
    date: date_ | None = Query(
        default=None, description="Match day (YYYY-MM-DD). Defaults to the latest day."
    ),
    league: str | None = Query(default=None, description="Optional league filter."),
    db: AsyncSession = Depends(get_db),
    ctx: AccessContext = Depends(get_access_context),
) -> PredictionsResponse:
    # Default to the most recent match day present in the DB.
    if date is None:
        date = await db.scalar(select(Match.match_date).order_by(Match.match_date.desc()).limit(1))

    stmt = (
        select(Match)
        .where(Match.match_date == date)
        .options(selectinload(Match.predictions))
        .order_by(Match.league, Match.kickoff_utc, Match.id)
    )
    if league:
        stmt = stmt.where(Match.league == league)

    matches = list(await db.scalars(stmt)) if date is not None else []
    tier = ctx.tier
    return PredictionsResponse(
        date=date,
        access_level=tier,
        is_full_access=ctx.is_full_access,
        count=len(matches),
        matches=[MatchOut.from_model(m, tier=tier) for m in matches],
    )


@router.get("/predictions/dates", response_model=list[date_])
async def list_prediction_dates(db: AsyncSession = Depends(get_db)) -> list[date_]:
    """Distinct match days present in the DB, ascending.

    The date navigator uses this to land on a day that actually has fixtures
    (today when it has matches, otherwise the nearest upcoming day).
    """
    rows = await db.scalars(
        select(Match.match_date).distinct().order_by(Match.match_date.asc())
    )
    return list(rows)


@router.get("/match/{match_id}", response_model=MatchOut)
async def get_match(
    match_id: int,
    db: AsyncSession = Depends(get_db),
    ctx: AccessContext = Depends(get_access_context),
) -> MatchOut:
    match = await db.scalar(
        select(Match).where(Match.id == match_id).options(selectinload(Match.predictions))
    )
    if match is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    return MatchOut.from_model(match, tier=ctx.tier)
