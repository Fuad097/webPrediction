"""`predictions` — one row per (match × model); all market fields.

Design note (DATA_CONTRACT §7): the exact ~73 source columns are not yet locked, so
typed columns cover the markets we know, and a JSON `extra` blob absorbs anything the
real S3 sample adds. That turns schema drift into a migration rather than a rewrite.
Over/under, corners and cards lines are stored as JSON maps (line -> probability) so
new lines never require new columns.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, TYPE_CHECKING

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    JSON,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.core.time import utcnow

if TYPE_CHECKING:
    from app.models.match import Match


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(
        ForeignKey("matches.id", ondelete="CASCADE"), index=True
    )
    # "math" | "ml" (ModelKind). Part of the natural key with the match.
    model: Mapped[str] = mapped_column(String(8), index=True)

    # ---- score market (GUEST-VISIBLE) ----
    most_likely_score: Mapped[str | None] = mapped_column(String(16), nullable=True)
    most_likely_score_prob: Mapped[float | None] = mapped_column(Float, nullable=True)
    pred_home_goals: Mapped[float | None] = mapped_column(Float, nullable=True)
    pred_away_goals: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Top-N alternate scorelines: [{"score": "2-1", "prob": 0.08}, ...]
    alt_scores: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)

    # ---- 1X2 (winner) ----
    prob_home_win: Mapped[float | None] = mapped_column(Float, nullable=True)
    prob_draw: Mapped[float | None] = mapped_column(Float, nullable=True)
    prob_away_win: Mapped[float | None] = mapped_column(Float, nullable=True)
    pred_1x2: Mapped[str | None] = mapped_column(String(4), nullable=True)

    # ---- over/under goals: {"0.5": {"over": .97, "under": .03}, "2.5": {...}} ----
    over_under: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    # ---- BTTS ----
    prob_btts_yes: Mapped[float | None] = mapped_column(Float, nullable=True)
    prob_btts_no: Mapped[float | None] = mapped_column(Float, nullable=True)

    # ---- corners ----
    pred_corners: Mapped[float | None] = mapped_column(Float, nullable=True)
    # {"8.5": 0.62, "9.5": 0.44, ...}
    corners_over: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    # ---- cards ----
    pred_cards: Mapped[float | None] = mapped_column(Float, nullable=True)
    cards_over: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    # ---- red card ----
    prob_red_card: Mapped[float | None] = mapped_column(Float, nullable=True)

    # ---- model meta + drift-tolerant catch-all ----
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    generated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Any source column we have not mapped to a typed field yet (DATA_CONTRACT §7).
    extra: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    match: Mapped["Match"] = relationship(back_populates="predictions")

    __table_args__ = (
        # A match has at most one prediction per model — the upsert target.
        # (The `model` column is already indexed via index=True → ix_predictions_model.)
        UniqueConstraint("match_id", "model", name="uq_prediction_match_model"),
    )
