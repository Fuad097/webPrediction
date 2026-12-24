"""Live scores and league names from the bot's JSON files. Public: scores are free."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Response

from app.services.feed import league_directory, live_snapshot

router = APIRouter(tags=["live"])


@router.get("/live")
async def live(response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    return live_snapshot()


@router.get("/leagues")
async def leagues(response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=600"
    return {"leagues": league_directory()}
