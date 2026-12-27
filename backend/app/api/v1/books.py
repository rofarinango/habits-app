from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.context import RequestContext, get_request_context
from app.db.session import get_db
from app.schemas.book import (
    BookCreate,
    BookListResponse,
    BookResponse,
    BookStatus,
    BookStatusResponse,
    BookStatusUpdate,
    BookUpdate,
)
from app.services import book as book_service
from app.services.book import BookConflictError, BookNotFoundError, BookValidationError
from app.services.habit import HabitNotFoundError

router = APIRouter(prefix="/books", tags=["books"])


@router.post(
    "",
    response_model=BookResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_book(
    payload: BookCreate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> BookResponse:
    """Add a book manually to the personal reading library."""
    try:
        return book_service.create_book(
            db,
            actor_id=request_context.actor_id,
            payload=payload,
        )
    except HabitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BookValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except BookConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.get(
    "",
    response_model=BookListResponse,
)
async def list_books(
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
    book_status: Annotated[BookStatus | None, Query(alias="status")] = None,
    habit_id: Annotated[str | None, Query()] = None,
    include_archived: Annotated[bool, Query()] = False,
) -> BookListResponse:
    """List personal library books scoped to the active actor."""
    return book_service.list_books(
        db,
        actor_id=request_context.actor_id,
        status=book_status,
        habit_id=habit_id,
        include_archived=include_archived,
    )


@router.get(
    "/{book_id}",
    response_model=BookResponse,
)
async def get_book(
    book_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> BookResponse:
    """Retrieve a single book with server-derived reading progress."""
    try:
        return book_service.get_book(
            db,
            actor_id=request_context.actor_id,
            book_id=book_id,
        )
    except BookNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.patch(
    "/{book_id}",
    response_model=BookResponse,
)
async def update_book(
    book_id: str,
    payload: BookUpdate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> BookResponse:
    """Partially update book metadata without modifying historical reading logs."""
    try:
        return book_service.update_book(
            db,
            actor_id=request_context.actor_id,
            book_id=book_id,
            payload=payload,
        )
    except BookNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BookValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc


@router.post(
    "/{book_id}/status",
    response_model=BookStatusResponse,
)
async def update_book_status(
    book_id: str,
    payload: BookStatusUpdate,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> BookStatusResponse:
    """Transition a book between queue, currently_reading, and completed states."""
    try:
        return book_service.update_book_status(
            db,
            actor_id=request_context.actor_id,
            book_id=book_id,
            payload=payload,
        )
    except BookNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post(
    "/{book_id}/archive",
    response_model=BookResponse,
)
async def archive_book(
    book_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> BookResponse:
    """Archive a book while preserving its immutable reading logs."""
    try:
        return book_service.archive_book(
            db,
            actor_id=request_context.actor_id,
            book_id=book_id,
        )
    except BookNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post(
    "/{book_id}/restore",
    response_model=BookResponse,
)
async def restore_book(
    book_id: str,
    request_context: Annotated[RequestContext, Depends(get_request_context)],
    db: Annotated[Session, Depends(get_db)],
) -> BookResponse:
    """Restore an archived book back to active library status."""
    try:
        return book_service.restore_book(
            db,
            actor_id=request_context.actor_id,
            book_id=book_id,
        )
    except BookNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
