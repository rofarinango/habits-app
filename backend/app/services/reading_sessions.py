from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.book import Book
from app.models.habit import Habit
from app.models.session_log import SessionLog
from app.schemas.book import ReadingUnit
from app.schemas.reading import (
    ReadingHistoryResponse,
    ReadingSessionCreate,
    ReadingSessionCreatedResponse,
    ReadingSessionSummaryResponse,
)
from app.services.achievements import evaluate_and_persist_achievements
from app.services.book import BookConflictError, get_book_or_raise, to_book_response
from app.services.habit import load_logs_by_habit_ids, to_streak_response
from app.services.reading import (
    build_reading_payload,
    compute_reading_summary,
    is_reading_session_log,
)
from app.services.session_log import to_session_log_response
from app.services.streak import compute_streak


def _as_reading_unit(raw: object) -> ReadingUnit:
    if raw == "chapters":
        return "chapters"
    return "pages"


def _as_positive_int(raw: object, fallback: float | None) -> int:
    if isinstance(raw, int) and not isinstance(raw, bool):
        return max(raw, 0)
    if isinstance(raw, float):
        return max(round(raw), 0)
    if fallback is not None:
        return max(round(fallback), 0)
    return 0


def _to_reading_summary_item(log: SessionLog, habit: Habit) -> ReadingSessionSummaryResponse:
    payload = log.payload_json
    raw_book_id = payload.get("book_id")
    book_id = raw_book_id if isinstance(raw_book_id, str) else None
    book_title = str(payload.get("book_title", "Book"))
    book_author = str(payload.get("book_author", ""))
    unit = _as_reading_unit(payload.get("unit", log.unit))
    quantity = _as_positive_int(payload.get("amount"), log.quantity)
    mark_completed = bool(payload.get("mark_completed", False))

    return ReadingSessionSummaryResponse(
        session_id=log.id,
        habit_id=log.habit_id,
        habit_name=habit.name,
        book_id=book_id,
        book_title=book_title,
        book_author=book_author,
        unit=unit,
        quantity=quantity,
        mark_completed=mark_completed,
        local_date=log.local_date,
        logged_at=log.logged_at,
        notes=log.notes,
    )


def log_reading_session(
    db: Session,
    *,
    actor_id: str,
    book_id: str,
    payload: ReadingSessionCreate,
    as_of_date: date | None = None,
) -> ReadingSessionCreatedResponse:
    """Append an immutable reading Session/Log, update Book lifecycle, and recalculate Streak."""
    book = get_book_or_raise(db, actor_id=actor_id, book_id=book_id)
    if book.is_archived:
        msg = f"Cannot log a reading session for archived book '{book_id}'."
        raise BookConflictError(msg)
    if book.status == "completed":
        msg = f"Cannot log a reading session for completed book '{book_id}'. Reopen it first."
        raise BookConflictError(msg)
    if book.habit.is_archived:
        msg = f"Cannot log a reading session for archived habit '{book.habit_id}'."
        raise BookConflictError(msg)

    now = datetime.now(UTC)
    effective_local_date = payload.local_date if payload.local_date is not None else now.date()

    # Auto-promote queue -> currently_reading; optionally complete book on this session.
    if book.status == "queue":
        book.status = "currently_reading"
        if book.started_at is None:
            book.started_at = now
        book.updated_at = now

    if payload.mark_completed:
        book.status = "completed"
        if book.started_at is None:
            book.started_at = now
        book.completed_at = now
        book.updated_at = now

    payload_json = build_reading_payload(
        book_id=book.id,
        book_title=book.title,
        book_author=book.author,
        unit=payload.unit,
        amount=payload.quantity,
        mark_completed=payload.mark_completed,
    )

    log = SessionLog(
        habit_id=book.habit_id,
        actor_id=actor_id,
        local_date=effective_local_date,
        quantity=float(payload.quantity),
        unit=payload.unit,
        notes=payload.notes,
        payload_json=payload_json,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    loaded_book = get_book_or_raise(db, actor_id=actor_id, book_id=book.id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[loaded_book.habit_id])
    habit_logs = logs_by_habit.get(loaded_book.habit_id, [])

    streak_eval_date = as_of_date if as_of_date is not None else effective_local_date
    streak = compute_streak(
        loaded_book.habit,
        habit_logs,
        as_of_date=streak_eval_date,
    )
    newly_unlocked = evaluate_and_persist_achievements(
        db,
        actor_id=actor_id,
        trigger_session_id=log.id,
        as_of_date=streak_eval_date,
    )

    return ReadingSessionCreatedResponse(
        session=to_session_log_response(log, loaded_book.habit),
        book=to_book_response(loaded_book, habit_logs),
        streak=to_streak_response(streak),
        newly_unlocked_achievements=newly_unlocked,
    )


def get_reading_history(
    db: Session,
    *,
    actor_id: str,
    book_id: str | None = None,
    habit_id: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = 50,
) -> ReadingHistoryResponse:
    """Return server-computed reading totals and reverse-chronological immutable reading logs."""
    book_stmt = select(Book).where(Book.actor_id == actor_id)
    if book_id is not None:
        book_stmt = book_stmt.where(Book.id == book_id)
    if habit_id is not None:
        book_stmt = book_stmt.where(Book.habit_id == habit_id)
    books = db.scalars(book_stmt).all()

    filters = [SessionLog.actor_id == actor_id]
    if habit_id is not None:
        filters.append(SessionLog.habit_id == habit_id)
    if from_date is not None:
        filters.append(SessionLog.local_date >= from_date)
    if to_date is not None:
        filters.append(SessionLog.local_date <= to_date)

    rows = db.execute(
        select(SessionLog, Habit)
        .join(Habit, SessionLog.habit_id == Habit.id)
        .where(*filters)
        .order_by(
            SessionLog.local_date.desc(),
            SessionLog.logged_at.desc(),
            SessionLog.id.desc(),
        )
    ).all()

    matching_rows: list[tuple[SessionLog, Habit]] = []
    for log, habit in rows:
        if not is_reading_session_log(log):
            continue
        if book_id is not None and log.payload_json.get("book_id") != book_id:
            continue
        matching_rows.append((log, habit))

    matching_logs = [log for log, _ in matching_rows]
    summary = compute_reading_summary(books, matching_logs)

    items = [_to_reading_summary_item(log, habit) for log, habit in matching_rows[:limit]]

    return ReadingHistoryResponse(
        total_sessions=summary.total_sessions,
        total_pages_read=summary.total_pages_read,
        total_chapters_read=summary.total_chapters_read,
        books_completed=summary.books_completed,
        books_currently_reading=summary.books_currently_reading,
        books_in_queue=summary.books_in_queue,
        items=items,
    )
