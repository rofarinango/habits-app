from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.routine import (
    RoutineCreate,
    RoutineDetailResponse,
    RoutineListResponse,
    RoutineUpdate,
)
from app.services import routine as routine_service
from app.services.habit import HabitNotFoundError
from app.services.routine import (
    RoutineConflictError,
    RoutineNotFoundError,
    RoutineValidationError,
)

router = APIRouter(prefix="/routines", tags=["routines"])


@router.post(
    "",
    response_model=RoutineDetailResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_routine(
    payload: RoutineCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> RoutineDetailResponse:
    """Create a reusable Kettlebell Routine template."""
    try:
        return routine_service.create_routine(
            db,
            actor_id=request_context.actor_id,
            payload=payload,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RoutineValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except RoutineConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.get(
    "",
    response_model=RoutineListResponse,
)
async def list_routines(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    include_archived: Annotated[bool, Query()] = False,
    habit_id: Annotated[str | None, Query()] = None,
) -> RoutineListResponse:
    """List Kettlebell Routines scoped to the active actor."""
    return routine_service.list_routines(
        db,
        actor_id=request_context.actor_id,
        include_archived=include_archived,
        habit_id=habit_id,
    )


@router.get(
    "/{routine_id}",
    response_model=RoutineDetailResponse,
)
async def get_routine(
    routine_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> RoutineDetailResponse:
    """Retrieve a Routine template along with inline previous-session performance."""
    try:
        return routine_service.get_routine_detail(
            db,
            actor_id=request_context.actor_id,
            routine_id=routine_id,
        )
    except RoutineNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.patch(
    "/{routine_id}",
    response_model=RoutineDetailResponse,
)
async def update_routine(
    routine_id: str,
    payload: RoutineUpdate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> RoutineDetailResponse:
    """Update a Routine template's metadata or ordered exercises."""
    try:
        return routine_service.update_routine(
            db,
            actor_id=request_context.actor_id,
            routine_id=routine_id,
            payload=payload,
        )
    except RoutineNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RoutineValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc


@router.post(
    "/{routine_id}/archive",
    response_model=RoutineDetailResponse,
)
async def archive_routine(
    routine_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> RoutineDetailResponse:
    """Archive a Routine template while preserving historical workout logs."""
    try:
        return routine_service.archive_routine(
            db,
            actor_id=request_context.actor_id,
            routine_id=routine_id,
        )
    except RoutineNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post(
    "/{routine_id}/restore",
    response_model=RoutineDetailResponse,
)
async def restore_routine(
    routine_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> RoutineDetailResponse:
    """Restore an archived Routine template back to active status."""
    try:
        return routine_service.restore_routine(
            db,
            actor_id=request_context.actor_id,
            routine_id=routine_id,
        )
    except RoutineNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
