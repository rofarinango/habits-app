from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.context import RequestContext, get_request_context
from app.db.session import get_db

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    """Structured health-check payload for GET /api/v1/health."""

    status: Literal["ok", "degraded"]
    version: str
    environment: str
    database: Literal["ok", "error"]
    timestamp: datetime


@router.get(
    "/health",
    response_model=HealthResponse,
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": HealthResponse,
            "description": "Database connectivity check failed.",
        }
    },
)
async def get_health(
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> HealthResponse:
    """Return API status metadata and verify live SQLite database connectivity."""
    _ = request_context.actor_id
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return HealthResponse(
            status="degraded",
            version=settings.app_version,
            environment=settings.environment,
            database="error",
            timestamp=datetime.now(UTC),
        )

    return HealthResponse(
        status="ok",
        version=settings.app_version,
        environment=settings.environment,
        database="ok",
        timestamp=datetime.now(UTC),
    )
