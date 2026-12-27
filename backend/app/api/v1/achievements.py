from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.achievement import AchievementListResponse
from app.schemas.routine import WeightUnit
from app.services import achievements as achievements_service
from app.services.achievements_catalog import AchievementCategory, AchievementStatus

router = APIRouter(prefix="/achievements", tags=["achievements"])


@router.get(
    "",
    response_model=AchievementListResponse,
)
async def list_achievements(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    category: Annotated[AchievementCategory | None, Query()] = None,
    achievement_status: Annotated[AchievementStatus | None, Query(alias="status")] = None,
    display_unit: Annotated[WeightUnit, Query()] = "kg",
    as_of_date: Annotated[date | None, Query()] = None,
) -> AchievementListResponse:
    """Return the actor's read-only Achievement catalog with live server-derived progress."""
    return achievements_service.list_achievements(
        db,
        actor_id=request_context.actor_id,
        category=category,
        status=achievement_status,
        display_unit=display_unit,
        as_of_date=as_of_date,
    )
