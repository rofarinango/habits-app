from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

import pytest

from app.services.reading import (
    build_reading_payload,
    compute_book_progress,
    compute_reading_summary,
    is_reading_session_log,
)


@dataclass
class _BookStub:
    id: str
    status: str = "currently_reading"
    is_archived: bool = False
    total_pages: int | None = None
    total_chapters: int | None = None


@dataclass
class _SessionLogStub:
    id: str
    local_date: date
    logged_at: datetime
    quantity: float | None
    unit: str | None
    payload_json: dict[str, Any]


def test_build_reading_payload_validates_amount_and_serializes_fields() -> None:
    payload = build_reading_payload(
        book_id="b1",
        book_title="Deep Work",
        book_author="Cal Newport",
        unit="pages",
        amount=30,
        mark_completed=False,
    )
    assert payload == {
        "kind": "reading_session",
        "book_id": "b1",
        "book_title": "Deep Work",
        "book_author": "Cal Newport",
        "unit": "pages",
        "amount": 30,
        "mark_completed": False,
    }

    with pytest.raises(ValueError, match="at least 1"):
        build_reading_payload(
            book_id="b1",
            book_title="Deep Work",
            book_author="Cal Newport",
            unit="pages",
            amount=0,
            mark_completed=False,
        )


def test_compute_book_progress_handles_pages_chapters_mixed_and_ignores_unrelated_logs() -> None:
    book_pages = _BookStub(id="b1", total_pages=300, total_chapters=10)
    book_chapters_only = _BookStub(id="b2", total_pages=None, total_chapters=8)
    book_no_totals = _BookStub(id="b3", total_pages=None, total_chapters=None)

    logs = [
        _SessionLogStub(
            id="kb-log",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 9, 0, tzinfo=UTC),
            quantity=500.0,
            unit="kg",
            payload_json={"kind": "kettlebell_workout", "routine_id": "r1"},
        ),
        _SessionLogStub(
            id="s1",
            local_date=date(2026, 12, 24),
            logged_at=datetime(2026, 12, 24, 21, 0, tzinfo=UTC),
            quantity=45.0,
            unit="pages",
            payload_json=build_reading_payload(
                book_id="b1",
                book_title="Deep Work",
                book_author="Cal Newport",
                unit="pages",
                amount=45,
                mark_completed=False,
            ),
        ),
        _SessionLogStub(
            id="s2",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 21, 0, tzinfo=UTC),
            quantity=2.0,
            unit="chapters",
            payload_json=build_reading_payload(
                book_id="b1",
                book_title="Deep Work",
                book_author="Cal Newport",
                unit="chapters",
                amount=2,
                mark_completed=False,
            ),
        ),
        _SessionLogStub(
            id="s3",
            local_date=date(2026, 12, 25),
            logged_at=datetime(2026, 12, 25, 20, 0, tzinfo=UTC),
            quantity=10.0,
            unit="chapters",
            payload_json=build_reading_payload(
                book_id="b2",
                book_title="Meditation",
                book_author="Marcus",
                unit="chapters",
                amount=10,
                mark_completed=True,
            ),
        ),
        _SessionLogStub(
            id="s4",
            local_date=date(2026, 12, 23),
            logged_at=datetime(2026, 12, 23, 20, 0, tzinfo=UTC),
            quantity=20.0,
            unit="pages",
            payload_json=build_reading_payload(
                book_id="b3",
                book_title="Essays",
                book_author="Montaigne",
                unit="pages",
                amount=20,
                mark_completed=False,
            ),
        ),
    ]

    assert is_reading_session_log(logs[0]) is False
    assert is_reading_session_log(logs[1]) is True

    # Precedence: total_pages used over total_chapters when both set (45 / 300 = 15.0%)
    p1 = compute_book_progress(book_pages, logs)
    assert p1.pages_read == 45
    assert p1.chapters_read == 2
    assert p1.sessions_count == 2
    assert p1.last_read_date == date(2026, 12, 26)
    assert p1.percent_complete == 15.0

    # Chapters fallback + capped at 100.0% on overshoot (10 / 8 -> 100.0%)
    p2 = compute_book_progress(book_chapters_only, logs)
    assert p2.pages_read == 0
    assert p2.chapters_read == 10
    assert p2.sessions_count == 1
    assert p2.last_read_date == date(2026, 12, 25)
    assert p2.percent_complete == 100.0

    # Neither total_pages nor total_chapters -> percent_complete is None
    p3 = compute_book_progress(book_no_totals, logs)
    assert p3.pages_read == 20
    assert p3.percent_complete is None


def test_compute_reading_summary_counts_active_shelves_and_all_historical_logs() -> None:
    books = [
        _BookStub(id="b1", status="currently_reading", is_archived=False),
        _BookStub(id="b2", status="completed", is_archived=False),
        _BookStub(id="b3", status="queue", is_archived=False),
        _BookStub(id="b4", status="completed", is_archived=True),
    ]
    logs = [
        _SessionLogStub(
            id="s1",
            local_date=date(2026, 12, 25),
            logged_at=datetime(2026, 12, 25, 20, 0, tzinfo=UTC),
            quantity=30.0,
            unit="pages",
            payload_json=build_reading_payload(
                book_id="b1",
                book_title="Deep Work",
                book_author="Cal Newport",
                unit="pages",
                amount=30,
                mark_completed=False,
            ),
        ),
        _SessionLogStub(
            id="s2",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 20, 0, tzinfo=UTC),
            quantity=3.0,
            unit="chapters",
            payload_json=build_reading_payload(
                book_id="b4",
                book_title="Archived Book",
                book_author="Author",
                unit="chapters",
                amount=3,
                mark_completed=True,
            ),
        ),
    ]

    summary = compute_reading_summary(books, logs)
    assert summary.total_sessions == 2
    assert summary.total_pages_read == 30
    assert summary.total_chapters_read == 3
    assert summary.books_currently_reading == 1
    assert summary.books_completed == 1
    assert summary.books_in_queue == 1
