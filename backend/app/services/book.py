from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import cast

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.book import Book
from app.models.session_log import SessionLog
from app.schemas.book import (
    BookCreate,
    BookListResponse,
    BookProgressResponse,
    BookResponse,
    BookStatus,
    BookStatusResponse,
    BookStatusUpdate,
    BookUpdate,
)
from app.services.achievements import evaluate_and_persist_achievements
from app.services.habit import get_habit_or_raise, load_logs_by_habit_ids
from app.services.reading import compute_book_progress


class BookNotFoundError(Exception):
    """Raised when a Book does not exist or is not owned by the active actor."""


class BookValidationError(Exception):
    """Raised when a Book payload violates domain constraints."""


class BookConflictError(Exception):
    """Raised when a Book operation conflicts with archived or completed state."""


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def to_book_response(book: Book, logs: Sequence[SessionLog]) -> BookResponse:
    """Serialize a Book ORM instance with server-derived reading progress."""
    progress = compute_book_progress(book, logs)
    return BookResponse(
        id=book.id,
        habit_id=book.habit_id,
        habit_name=book.habit.name,
        title=book.title,
        author=book.author,
        status=cast(BookStatus, book.status),
        total_pages=book.total_pages,
        total_chapters=book.total_chapters,
        notes=book.notes,
        started_at=_as_utc(book.started_at),
        completed_at=_as_utc(book.completed_at),
        is_archived=book.is_archived,
        created_at=_as_utc(book.created_at) or book.created_at,
        updated_at=_as_utc(book.updated_at) or book.updated_at,
        progress=BookProgressResponse(
            pages_read=progress.pages_read,
            chapters_read=progress.chapters_read,
            sessions_count=progress.sessions_count,
            last_read_date=progress.last_read_date,
            percent_complete=progress.percent_complete,
        ),
    )


def get_book_or_raise(db: Session, *, actor_id: str, book_id: str) -> Book:
    """Fetch an actor-scoped Book with parent Habit loaded."""
    book = db.scalar(
        select(Book)
        .options(selectinload(Book.habit))
        .where(
            Book.id == book_id,
            Book.actor_id == actor_id,
        )
    )
    if book is None:
        msg = f"Book '{book_id}' not found."
        raise BookNotFoundError(msg)
    return book


def create_book(
    db: Session,
    *,
    actor_id: str,
    payload: BookCreate,
) -> BookResponse:
    """Manually add a Book linked to an active reading-domain Habit."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=payload.habit_id)
    if habit.domain != "reading":
        msg = "Books can only be linked to habits with domain 'reading'."
        raise BookValidationError(msg)
    if habit.is_archived:
        msg = f"Cannot add a book for archived habit '{habit.id}'."
        raise BookConflictError(msg)

    now = datetime.now(UTC)
    started_at = now if payload.status in ("currently_reading", "completed") else None
    completed_at = now if payload.status == "completed" else None

    book = Book(
        actor_id=actor_id,
        habit_id=habit.id,
        title=payload.title,
        author=payload.author,
        status=payload.status,
        total_pages=payload.total_pages,
        total_chapters=payload.total_chapters,
        notes=payload.notes,
        started_at=started_at,
        completed_at=completed_at,
    )
    db.add(book)
    db.commit()

    loaded = get_book_or_raise(db, actor_id=actor_id, book_id=book.id)
    return to_book_response(loaded, [])


def list_books(
    db: Session,
    *,
    actor_id: str,
    status: BookStatus | None = None,
    habit_id: str | None = None,
    include_archived: bool = False,
) -> BookListResponse:
    """List actor-scoped Books with server-derived progress."""
    stmt = select(Book).options(selectinload(Book.habit)).where(Book.actor_id == actor_id)
    if not include_archived:
        stmt = stmt.where(Book.is_archived.is_(False))
    if status is not None:
        stmt = stmt.where(Book.status == status)
    if habit_id is not None:
        stmt = stmt.where(Book.habit_id == habit_id)
    stmt = stmt.order_by(Book.created_at.asc(), Book.id.asc())

    books = db.scalars(stmt).all()
    habit_ids = list({book.habit_id for book in books})
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=habit_ids)

    items = [to_book_response(book, logs_by_habit.get(book.habit_id, [])) for book in books]
    return BookListResponse(items=items, total=len(items))


def get_book(
    db: Session,
    *,
    actor_id: str,
    book_id: str,
) -> BookResponse:
    """Retrieve a single Book with server-derived reading progress."""
    book = get_book_or_raise(db, actor_id=actor_id, book_id=book_id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[book.habit_id])
    return to_book_response(book, logs_by_habit.get(book.habit_id, []))


def update_book(
    db: Session,
    *,
    actor_id: str,
    book_id: str,
    payload: BookUpdate,
) -> BookResponse:
    """Partially update a Book's metadata without mutating historical Session/Log rows."""
    book = get_book_or_raise(db, actor_id=actor_id, book_id=book_id)
    fields_set = payload.model_fields_set

    if "title" in fields_set:
        if payload.title is None:
            msg = "title cannot be null."
            raise BookValidationError(msg)
        book.title = payload.title

    if "author" in fields_set:
        if payload.author is None:
            msg = "author cannot be null."
            raise BookValidationError(msg)
        book.author = payload.author

    if "total_pages" in fields_set:
        book.total_pages = payload.total_pages

    if "total_chapters" in fields_set:
        book.total_chapters = payload.total_chapters

    if "notes" in fields_set:
        book.notes = payload.notes

    book.updated_at = datetime.now(UTC)
    db.commit()

    loaded = get_book_or_raise(db, actor_id=actor_id, book_id=book.id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[loaded.habit_id])
    return to_book_response(loaded, logs_by_habit.get(loaded.habit_id, []))


def update_book_status(
    db: Session,
    *,
    actor_id: str,
    book_id: str,
    payload: BookStatusUpdate,
) -> BookStatusResponse:
    """Transition a Book across queue, currently_reading, and completed states."""
    book = get_book_or_raise(db, actor_id=actor_id, book_id=book_id)
    now = datetime.now(UTC)
    next_status = payload.status

    if next_status == "currently_reading":
        if book.started_at is None:
            book.started_at = now
        book.completed_at = None
    elif next_status == "completed":
        if book.started_at is None:
            book.started_at = now
        if book.completed_at is None:
            book.completed_at = now
    elif next_status == "queue":
        book.completed_at = None

    book.status = next_status
    book.updated_at = now
    db.commit()

    newly_unlocked = (
        evaluate_and_persist_achievements(db, actor_id=actor_id)
        if next_status == "completed"
        else []
    )

    loaded = get_book_or_raise(db, actor_id=actor_id, book_id=book.id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[loaded.habit_id])
    base = to_book_response(loaded, logs_by_habit.get(loaded.habit_id, []))
    return BookStatusResponse(
        **base.model_dump(),
        newly_unlocked_achievements=newly_unlocked,
    )


def archive_book(
    db: Session,
    *,
    actor_id: str,
    book_id: str,
) -> BookResponse:
    """Archive a Book while preserving historical Session/Log records."""
    book = get_book_or_raise(db, actor_id=actor_id, book_id=book_id)
    if not book.is_archived:
        book.is_archived = True
        book.updated_at = datetime.now(UTC)
        db.commit()
        book = get_book_or_raise(db, actor_id=actor_id, book_id=book.id)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[book.habit_id])
    return to_book_response(book, logs_by_habit.get(book.habit_id, []))


def restore_book(
    db: Session,
    *,
    actor_id: str,
    book_id: str,
) -> BookResponse:
    """Restore an archived Book back to active library status."""
    book = get_book_or_raise(db, actor_id=actor_id, book_id=book_id)
    if book.is_archived:
        book.is_archived = False
        book.updated_at = datetime.now(UTC)
        db.commit()
        book = get_book_or_raise(db, actor_id=actor_id, book_id=book.id)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[book.habit_id])
    return to_book_response(book, logs_by_habit.get(book.habit_id, []))
