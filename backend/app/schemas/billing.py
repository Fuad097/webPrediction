"""Billing request/response schemas."""
from __future__ import annotations

from app.models.enums import PlanInterval
from pydantic import BaseModel


class CheckoutRequest(BaseModel):
    plan: PlanInterval


class CheckoutResponse(BaseModel):
    url: str


class PortalResponse(BaseModel):
    url: str
