"""Track-record router — per model/market historical accuracy.

Design decision: this aggregate accuracy is PUBLIC (not access-gated). It is the
model's reputation, not premium per-match content, and BUILD_PROMPT Phase 6 wants it
"visible (it builds trust)". The gated content is the per-match full markets, handled
in the predictions router.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models.track_record import TrackRecord
from app.schemas.prediction import TrackRecordOut

router = APIRouter(tags=["track-record"])


@router.get("/track-record", response_model=list[TrackRecordOut])
async def get_track_record(
    model: str | None = Query(default=None, description="Filter by model: math | ml."),
    db: AsyncSession = Depends(get_db),
) -> list[TrackRecordOut]:
    stmt = select(TrackRecord).order_by(TrackRecord.model, TrackRecord.market)
    if model:
        stmt = stmt.where(TrackRecord.model == model.lower())
    rows = await db.scalars(stmt)
    return [TrackRecordOut.from_model(r) for r in rows]
