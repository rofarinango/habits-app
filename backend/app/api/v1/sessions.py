from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.session_log import (
    SessionLogCreate,
    SessionLogCreatedResponse,
    SessionLogListResponse,
)
from app.services import session_log as session_log_service
from app.services.habit import HabitNotFoundError
from app.services.session_log import HabitArchivedError

router = APIRouter(tags=["sessions"])


@router.post(
    "/habits/{habit_id}/sessions",
    response_model=SessionLogCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_habit_session(
    habit_id: str,
    payload: SessionLogCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> SessionLogCreatedResponse:
    """Append an immutable Session/Log entry for an active Habit."""
    try:
        return session_log_service.create_session_log(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            payload=payload,
            as_of_date=as_of_date,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except HabitArchivedError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.get(
    "/habits/{habit_id}/sessions",
    response_model=SessionLogListResponse,
)
async def list_habit_sessions(
    habit_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    from_date: Annotated[date | None, Query()] = None,
    to_date: Annotated[date | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> SessionLogListResponse:
    """List immutable Session/Log entries for a specific Habit in reverse-chronological order."""
    try:
        return session_log_service.list_session_logs(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            from_date=from_date,
            to_date=to_date,
            limit=limit,
            offset=offset,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get(
    "/sessions",
    response_model=SessionLogListResponse,
)
async def list_sessions(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    habit_id: Annotated[str | None, Query()] = None,
    from_date: Annotated[date | None, Query()] = None,
    to_date: Annotated[date | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> SessionLogListResponse:
    """List immutable Session/Log history across all Habits for the active actor."""
    try:
        return session_log_service.list_session_logs(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            from_date=from_date,
            to_date=to_date,
            limit=limit,
            offset=offset,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
