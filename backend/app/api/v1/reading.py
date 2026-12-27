from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.reading import (
    ReadingHistoryResponse,
    ReadingSessionCreate,
    ReadingSessionCreatedResponse,
)
from app.services import reading_sessions as reading_sessions_service
from app.services.book import BookConflictError, BookNotFoundError

router = APIRouter(tags=["reading"])


@router.post(
    "/books/{book_id}/sessions",
    response_model=ReadingSessionCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def log_reading_session(
    book_id: str,
    payload: ReadingSessionCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    as_of_date: Annotated[date | None, Query()] = None,
) -> ReadingSessionCreatedResponse:
    """Append an immutable reading Session/Log entry for a Book."""
    try:
        return reading_sessions_service.log_reading_session(
            db,
            actor_id=request_context.actor_id,
            book_id=book_id,
            payload=payload,
            as_of_date=as_of_date,
        )
    except BookNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BookConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.get(
    "/reading/history",
    response_model=ReadingHistoryResponse,
)
async def get_reading_history(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    book_id: Annotated[str | None, Query()] = None,
    habit_id: Annotated[str | None, Query()] = None,
    from_date: Annotated[date | None, Query()] = None,
    to_date: Annotated[date | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ReadingHistoryResponse:
    """Retrieve actor-scoped reading summary metrics and immutable reading logs."""
    return reading_sessions_service.get_reading_history(
        db,
        actor_id=request_context.actor_id,
        book_id=book_id,
        habit_id=habit_id,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
    )
