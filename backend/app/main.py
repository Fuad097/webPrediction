"""FastAPI application entrypoint.

Wires CORS, a health check, and the routers under the configured API prefix. Routers
are mounted under `settings.api_v1_prefix` (default `/api`); OpenAPI docs live at
`/docs`. Billing endpoints (Phase 5) are added here when that phase lands.
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import account, auth, billing, live, predictions, track_record

app = FastAPI(
    title="Football Predictor API",
    version="0.1.0",
    description="Access-gated football predictions, auth and billing.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["meta"])
async def health() -> dict:
    return {"status": "ok", "env": settings.app_env}


_prefix = settings.api_v1_prefix.rstrip("/")
app.include_router(auth.router, prefix=_prefix)
app.include_router(predictions.router, prefix=_prefix)
app.include_router(track_record.router, prefix=_prefix)
app.include_router(billing.router, prefix=_prefix)
app.include_router(live.router, prefix=_prefix)
app.include_router(account.router, prefix=_prefix)
