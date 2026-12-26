from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.habit import (
    HabitCreate,
    HabitDomain,
    HabitListResponse,
    HabitResponse,
    HabitUpdate,
)
from app.services import habit as habit_service
from app.services.habit import HabitNotFoundError, HabitValidationError

router = APIRouter(prefix="/habits", tags=["habits"])


@router.post(
    "",
    response_model=HabitResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_habit(
    payload: HabitCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> HabitResponse:
    """Create a new Habit scoped to the active RequestContext actor."""
    return habit_service.create_habit(
        db,
        actor_id=request_context.actor_id,
        payload=payload,
        as_of_date=as_of_date,
    )


@router.get(
    "",
    response_model=HabitListResponse,
)
async def list_habits(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    include_archived: Annotated[bool, Query()] = False,
    domain: Annotated[HabitDomain | None, Query()] = None,
    as_of_date: Annotated[date | None, Query()] = None,
) -> HabitListResponse:
    """List Habits for the active actor with server-computed Streak summaries."""
    return habit_service.list_habits(
        db,
        actor_id=request_context.actor_id,
        include_archived=include_archived,
        domain=domain,
        as_of_date=as_of_date,
    )


@router.get(
    "/{habit_id}",
    response_model=HabitResponse,
)
async def get_habit(
    habit_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> HabitResponse:
    """Retrieve a single Habit by ID for the active actor."""
    try:
        return habit_service.get_habit(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            as_of_date=as_of_date,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.patch(
    "/{habit_id}",
    response_model=HabitResponse,
)
async def update_habit(
    habit_id: str,
    payload: HabitUpdate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> HabitResponse:
    """Partially update a Habit's configuration without modifying historical logs."""
    try:
        return habit_service.update_habit(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            payload=payload,
            as_of_date=as_of_date,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except HabitValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc


@router.post(
    "/{habit_id}/archive",
    response_model=HabitResponse,
)
async def archive_habit(
    habit_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> HabitResponse:
    """Archive a Habit while preserving its immutable Session/Log history."""
    try:
        return habit_service.archive_habit(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            as_of_date=as_of_date,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post(
    "/{habit_id}/restore",
    response_model=HabitResponse,
)
async def restore_habit(
    habit_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> HabitResponse:
    """Restore an archived Habit back to active status."""
    try:
        return habit_service.restore_habit(
            db,
            actor_id=request_context.actor_id,
            habit_id=habit_id,
            as_of_date=as_of_date,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
