"""`track_record` — per model/market historical accuracy (DATA_CONTRACT §4).

Aggregated from `graded_predictions.csv`. One row per (model, market), refreshed by
the ingest job. Shown in the full report to build trust in the predictions.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.time import utcnow


class TrackRecord(Base):
    __tablename__ = "track_record"

    id: Mapped[int] = mapped_column(primary_key=True)

    model: Mapped[str] = mapped_column(String(8), index=True)   # math | ml
    market: Mapped[str] = mapped_column(String(32), index=True)  # 1x2 | over_under | ...

    graded_count: Mapped[int] = mapped_column(Integer, default=0)
    correct_count: Mapped[int] = mapped_column(Integer, default=0)
    accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)  # correct/graded

    # Optional window bounds so the UI can say "last N days / since date".
    window_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    window_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    __table_args__ = (
        UniqueConstraint("model", "market", name="uq_track_record_model_market"),
    )
