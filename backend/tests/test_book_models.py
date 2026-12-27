from datetime import UTC, datetime

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.db.session import get_session_factory
from app.models import Book, Habit


def test_book_persists_defaults_and_optional_metadata(test_settings: Settings) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit = Habit(actor_id="actor-a", name="Daily Reading", domain="reading")
        db.add(habit)
        db.flush()

        book = Book(
            actor_id="actor-a",
            habit_id=habit.id,
            title="Deep Work",
            author="Cal Newport",
            total_pages=300,
            total_chapters=10,
            notes="Focus rules",
        )
        db.add(book)
        db.commit()
        book_id = book.id

    with session_local() as db:
        loaded = db.scalar(select(Book).where(Book.id == book_id))
        assert loaded is not None
        assert loaded.status == "queue"
        assert loaded.is_archived is False
        assert loaded.total_pages == 300
        assert loaded.total_chapters == 10
        assert loaded.started_at is None
        assert loaded.completed_at is None
        assert loaded.habit.name == "Daily Reading"

        started = datetime(2026, 12, 26, 12, 0, tzinfo=UTC)
        loaded.status = "currently_reading"
        loaded.started_at = started
        db.commit()

    with session_local() as db:
        reloaded = db.scalar(select(Book).where(Book.id == book_id))
        assert reloaded is not None
        assert reloaded.status == "currently_reading"
        assert reloaded.started_at is not None


def test_book_fk_restrict_on_habit_and_rejects_missing_habit(
    test_settings: Settings,
) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit = Habit(actor_id="local-single-user", name="Reading Habit", domain="reading")
        db.add(habit)
        db.flush()

        book = Book(
            actor_id="local-single-user",
            habit_id=habit.id,
            title="Atomic Habits",
            author="James Clear",
        )
        db.add(book)
        db.commit()
        habit_id = habit.id

    with session_local() as db:
        loaded_habit = db.scalar(select(Habit).where(Habit.id == habit_id))
        assert loaded_habit is not None
        db.delete(loaded_habit)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    with session_local() as db:
        orphan = Book(
            actor_id="local-single-user",
            habit_id="00000000-0000-0000-0000-000000000000",
            title="Orphan Book",
            author="Unknown",
        )
        db.add(orphan)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
