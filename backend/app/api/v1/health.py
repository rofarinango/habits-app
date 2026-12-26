from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.core.context import RequestContext, get_request_context

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    """Structured health-check payload for GET /api/v1/health."""

    status: Literal["ok", "degraded"]
    version: str
    environment: str
    database: Literal["ok", "not_configured", "error"]
    timestamp: datetime


@router.get("/health", response_model=HealthResponse)
async def get_health(
    settings: Annotated[Settings, Depends(get_settings)],
    request_context: Annotated[RequestContext, Depends(get_request_context)],
) -> HealthResponse:
    """Return API status metadata using the single-user request boundary."""
    _ = request_context.actor_id
    return HealthResponse(
        status="ok",
        version=settings.app_version,
        environment=settings.environment,
        database="not_configured",
        timestamp=datetime.now(UTC),
    )
