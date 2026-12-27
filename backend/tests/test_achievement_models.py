from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.db.session import get_session_factory
from app.models import AchievementUnlock, Habit, SessionLog


def test_achievement_unlock_enforces_actor_key_uniqueness_and_allows_cross_actor(
    test_settings: Settings,
) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit = Habit(actor_id="actor-a", name="Mobility", domain="generic")
        db.add(habit)
        db.flush()

        log = SessionLog(
            habit_id=habit.id,
            actor_id="actor-a",
            local_date=date(2026, 12, 26),
        )
        db.add(log)
        db.flush()

        unlock_a = AchievementUnlock(
            actor_id="actor-a",
            achievement_key="first_session",
            trigger_session_id=log.id,
        )
        # Another actor can unlock the same key cleanly (including null trigger_session_id)
        unlock_b = AchievementUnlock(
            actor_id="actor-b",
            achievement_key="first_session",
            trigger_session_id=None,
        )
        db.add_all([unlock_a, unlock_b])
        db.commit()

        # Duplicate (actor-a, first_session) must raise IntegrityError
        db.add(AchievementUnlock(actor_id="actor-a", achievement_key="first_session"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    with session_local() as db:
        rows = db.scalars(
            select(AchievementUnlock).where(AchievementUnlock.achievement_key == "first_session")
        ).all()
        assert len(rows) == 2
        assert {row.actor_id for row in rows} == {"actor-a", "actor-b"}
