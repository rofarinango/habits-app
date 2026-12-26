from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.db.session import get_session_factory
from app.models import Habit, SessionLog


def test_habit_and_session_log_defaults_and_isolated_json_fields(
    test_settings: Settings,
) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit_a = Habit(actor_id="actor-a", name="Daily Mobility")
        habit_b = Habit(
            actor_id="actor-b",
            name="Kettlebell Swings",
            domain="kettlebell",
            frequency_type="weekly_days",
            target_weekdays=[1, 3, 5],
            target_value=100.0,
            unit="reps",
        )
        db.add_all([habit_a, habit_b])
        db.flush()

        assert habit_a.config_json == {}
        assert habit_b.config_json == {}
        assert habit_a.config_json is not habit_b.config_json

        log = SessionLog(
            habit_id=habit_a.id,
            actor_id="actor-a",
            local_date=date(2026, 12, 26),
            quantity=15.0,
            unit="min",
            notes="Morning flow",
        )
        db.add(log)
        db.commit()
        habit_a_id = habit_a.id
        habit_b_id = habit_b.id

    with session_local() as db:
        loaded_a = db.scalar(select(Habit).where(Habit.id == habit_a_id))
        loaded_b = db.scalar(select(Habit).where(Habit.id == habit_b_id))
        assert loaded_a is not None
        assert loaded_b is not None

        assert loaded_a.domain == "generic"
        assert loaded_a.frequency_type == "daily"
        assert loaded_a.is_archived is False
        assert loaded_a.config_json == {}
        assert loaded_a.created_at is not None
        assert loaded_a.updated_at is not None

        assert loaded_b.domain == "kettlebell"
        assert loaded_b.frequency_type == "weekly_days"
        assert loaded_b.target_weekdays == [1, 3, 5]
        assert loaded_b.target_value == 100.0
        assert loaded_b.unit == "reps"

        actor_a_logs = db.scalars(select(SessionLog).where(SessionLog.actor_id == "actor-a")).all()
        assert len(actor_a_logs) == 1
        assert actor_a_logs[0].habit_id == habit_a_id
        assert actor_a_logs[0].local_date == date(2026, 12, 26)
        assert actor_a_logs[0].quantity == 15.0
        assert actor_a_logs[0].unit == "min"
        assert actor_a_logs[0].notes == "Morning flow"
        assert actor_a_logs[0].payload_json == {}
        assert actor_a_logs[0].logged_at is not None


def test_session_log_rejects_nonexistent_habit_fk(test_settings: Settings) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        orphan_log = SessionLog(
            habit_id="00000000-0000-0000-0000-000000000000",
            actor_id="local-single-user",
            local_date=date(2026, 12, 26),
        )
        db.add(orphan_log)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()


def test_habit_delete_restricted_when_session_logs_exist(
    test_settings: Settings,
) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit = Habit(actor_id="local-single-user", name="Protected History Habit")
        db.add(habit)
        db.flush()

        log = SessionLog(
            habit_id=habit.id,
            actor_id="local-single-user",
            local_date=date(2026, 12, 26),
        )
        db.add(log)
        db.commit()
        habit_id = habit.id

    with session_local() as db:
        loaded_habit = db.scalar(select(Habit).where(Habit.id == habit_id))
        assert loaded_habit is not None
        db.delete(loaded_habit)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
