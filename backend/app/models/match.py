"""`matches` — one row per fixture (see DATA_CONTRACT §2.1)."""
from __future__ import annotations

from datetime import date as date_, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.core.time import utcnow
from app.models.enums import MatchStatus

if TYPE_CHECKING:
    from app.models.prediction import Prediction


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)

    # Natural key from the source CSV (the real feed's `match_id` slug — up to ~80 chars
    # of league/date/team). Unique so ingest can upsert.
    fixture_id: Mapped[str] = mapped_column(String(128), unique=True, index=True)

    league: Mapped[str] = mapped_column(String(128), index=True)
    league_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    country: Mapped[str | None] = mapped_column(String(128), nullable=True)
    season: Mapped[str | None] = mapped_column(String(32), nullable=True)

    home_team: Mapped[str] = mapped_column(String(128))
    away_team: Mapped[str] = mapped_column(String(128))
    home_team_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    away_team_id: Mapped[str | None] = mapped_column(String(64), nullable=True)

    # Match day (for the /predictions?date= query) and precise kickoff in UTC.
    match_date: Mapped[date_] = mapped_column(Date, index=True)
    kickoff_utc: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    status: Mapped[str] = mapped_column(String(16), default=MatchStatus.SCHEDULED.value)

    # Final result once known (populated from graded data) — enables score display.
    home_score: Mapped[int | None] = mapped_column(nullable=True)
    away_score: Mapped[int | None] = mapped_column(nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    predictions: Mapped[list["Prediction"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )

    __table_args__ = (Index("ix_matches_date_league", "match_date", "league"),)
