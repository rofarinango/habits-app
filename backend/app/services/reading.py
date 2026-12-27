from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Literal, Protocol

BookStatus = Literal["queue", "currently_reading", "completed"]
ReadingUnit = Literal["pages", "chapters"]

READING_SESSION_KIND = "reading_session"


class BookProgressLike(Protocol):
    """Minimal structural interface for Book progress calculation."""

    id: str
    status: str
    is_archived: bool
    total_pages: int | None
    total_chapters: int | None


class ReadingSessionLogLike(Protocol):
    """Minimal structural interface for immutable Session/Log rows."""

    id: str
    local_date: date
    logged_at: datetime
    quantity: float | None
    unit: str | None
    payload_json: dict[str, Any]


@dataclass(frozen=True, slots=True)
class BookProgressSummary:
    """Server-derived per-book reading progress aggregated from immutable Session/Log rows."""

    pages_read: int
    chapters_read: int
    sessions_count: int
    last_read_date: date | None
    percent_complete: float | None


@dataclass(frozen=True, slots=True)
class ReadingSummaryStats:
    """Server-derived library-wide reading summary across books and immutable logs."""

    total_sessions: int
    total_pages_read: int
    total_chapters_read: int
    books_completed: int
    books_currently_reading: int
    books_in_queue: int


def build_reading_payload(
    *,
    book_id: str,
    book_title: str,
    book_author: str,
    unit: ReadingUnit,
    amount: int,
    mark_completed: bool,
) -> dict[str, Any]:
    """Serialize reading session metadata into immutable session_logs.payload_json."""
    if amount < 1:
        msg = "amount must be at least 1."
        raise ValueError(msg)
    return {
        "kind": READING_SESSION_KIND,
        "book_id": book_id,
        "book_title": book_title,
        "book_author": book_author,
        "unit": unit,
        "amount": int(amount),
        "mark_completed": bool(mark_completed),
    }


def is_reading_session_log(log: ReadingSessionLogLike) -> bool:
    """Return True if a SessionLog represents an immutable reading session entry."""
    payload = log.payload_json
    return isinstance(payload, dict) and payload.get("kind") == READING_SESSION_KIND


def _extract_reading_unit(log: ReadingSessionLogLike) -> ReadingUnit | None:
    raw = log.payload_json.get("unit", log.unit)
    if raw == "pages":
        return "pages"
    if raw == "chapters":
        return "chapters"
    return None


def _extract_reading_amount(log: ReadingSessionLogLike) -> int:
    raw_amount = log.payload_json.get("amount")
    if isinstance(raw_amount, int) and not isinstance(raw_amount, bool):
        return max(raw_amount, 0)
    if isinstance(raw_amount, float):
        return max(round(raw_amount), 0)
    if log.quantity is not None:
        return max(round(log.quantity), 0)
    return 0


def compute_book_progress(
    book: BookProgressLike,
    logs: Sequence[ReadingSessionLogLike],
) -> BookProgressSummary:
    """Compute server-derived reading progress for a single Book from immutable logs."""
    matching = [
        log
        for log in logs
        if is_reading_session_log(log) and log.payload_json.get("book_id") == book.id
    ]

    pages_read = 0
    chapters_read = 0
    for log in matching:
        unit = _extract_reading_unit(log)
        amount = _extract_reading_amount(log)
        if unit == "pages":
            pages_read += amount
        elif unit == "chapters":
            chapters_read += amount

    last_read_date = max((log.local_date for log in matching), default=None)

    percent_complete: float | None = None
    if book.total_pages is not None and book.total_pages > 0:
        percent_complete = min(100.0, round((pages_read / book.total_pages) * 100.0, 1))
    elif book.total_chapters is not None and book.total_chapters > 0:
        percent_complete = min(100.0, round((chapters_read / book.total_chapters) * 100.0, 1))

    return BookProgressSummary(
        pages_read=pages_read,
        chapters_read=chapters_read,
        sessions_count=len(matching),
        last_read_date=last_read_date,
        percent_complete=percent_complete,
    )


def compute_reading_summary(
    books: Sequence[BookProgressLike],
    logs: Sequence[ReadingSessionLogLike],
) -> ReadingSummaryStats:
    """Compute server-derived reading totals across active library shelves and immutable logs."""
    reading_logs = [log for log in logs if is_reading_session_log(log)]

    total_pages_read = 0
    total_chapters_read = 0
    for log in reading_logs:
        unit = _extract_reading_unit(log)
        amount = _extract_reading_amount(log)
        if unit == "pages":
            total_pages_read += amount
        elif unit == "chapters":
            total_chapters_read += amount

    active_books = [book for book in books if not book.is_archived]
    books_completed = sum(1 for book in active_books if book.status == "completed")
    books_currently_reading = sum(1 for book in active_books if book.status == "currently_reading")
    books_in_queue = sum(1 for book in active_books if book.status == "queue")

    return ReadingSummaryStats(
        total_sessions=len(reading_logs),
        total_pages_read=total_pages_read,
        total_chapters_read=total_chapters_read,
        books_completed=books_completed,
        books_currently_reading=books_currently_reading,
        books_in_queue=books_in_queue,
    )
