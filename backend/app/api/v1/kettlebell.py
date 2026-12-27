from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.kettlebell import (
    KettlebellHistoryResponse,
    RoutineSessionCreate,
    RoutineSessionCreatedResponse,
)
from app.schemas.routine import WeightUnit
from app.services import kettlebell_sessions as kettlebell_sessions_service
from app.services.routine import RoutineConflictError, RoutineNotFoundError

router = APIRouter(tags=["kettlebell"])


@router.post(
    "/routines/{routine_id}/sessions",
    response_model=RoutineSessionCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def complete_routine_session(
    routine_id: str,
    payload: RoutineSessionCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> RoutineSessionCreatedResponse:
    """Record a completed guided Kettlebell workout as an immutable Session/Log."""
    try:
        return kettlebell_sessions_service.complete_routine_session(
            db,
            actor_id=request_context.actor_id,
            routine_id=routine_id,
            payload=payload,
            as_of_date=as_of_date,
        )
    except RoutineNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RoutineConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.get(
    "/kettlebell/history",
    response_model=KettlebellHistoryResponse,
)
async def get_kettlebell_history(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    routine_id: Annotated[str | None, Query()] = None,
    habit_id: Annotated[str | None, Query()] = None,
    from_date: Annotated[date | None, Query()] = None,
    to_date: Annotated[date | None, Query()] = None,
    display_unit: Annotated[WeightUnit, Query()] = "kg",
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> KettlebellHistoryResponse:
    """Retrieve actor-scoped Kettlebell workout history and cumulative volume trends."""
    return kettlebell_sessions_service.get_kettlebell_history(
        db,
        actor_id=request_context.actor_id,
        routine_id=routine_id,
        habit_id=habit_id,
        from_date=from_date,
        to_date=to_date,
        display_unit=display_unit,
        limit=limit,
    )
