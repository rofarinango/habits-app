import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.db.session import get_session_factory
from app.models import Habit, Routine, RoutineExercise


def test_routine_persists_ordered_exercises_and_defaults(test_settings: Settings) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit = Habit(actor_id="actor-a", name="Kettlebell Training", domain="kettlebell")
        db.add(habit)
        db.flush()

        routine = Routine(
            actor_id="actor-a",
            habit_id=habit.id,
            name="Simple & Sinister",
            description="Swings + Get-ups",
        )
        # Add out-of-order positions to verify relationship order_by
        routine.exercises = [
            RoutineExercise(
                position=1,
                name="Turkish Get-Up",
                target_sets=5,
                target_reps=1,
                target_weight=16.0,
                weight_unit="kg",
            ),
            RoutineExercise(
                position=0,
                name="Two-Hand Swings",
                target_sets=10,
                target_reps=10,
                target_weight=24.0,
                weight_unit="kg",
            ),
        ]
        db.add(routine)
        db.commit()
        routine_id = routine.id

    with session_local() as db:
        loaded = db.scalar(select(Routine).where(Routine.id == routine_id))
        assert loaded is not None
        assert loaded.default_weight_unit == "kg"
        assert loaded.is_archived is False
        assert [ex.name for ex in loaded.exercises] == ["Two-Hand Swings", "Turkish Get-Up"]
        assert [ex.position for ex in loaded.exercises] == [0, 1]


def test_routine_fk_restrict_on_habit_and_cascade_on_exercises(
    test_settings: Settings,
) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        habit = Habit(actor_id="local-single-user", name="KB Habit", domain="kettlebell")
        db.add(habit)
        db.flush()

        routine = Routine(
            actor_id="local-single-user",
            habit_id=habit.id,
            name="Press Ladder",
            exercises=[
                RoutineExercise(
                    position=0,
                    name="Clean & Press",
                    target_sets=3,
                    target_reps=5,
                    target_weight=20.0,
                    weight_unit="kg",
                )
            ],
        )
        db.add(routine)
        db.commit()
        habit_id = habit.id
        routine_id = routine.id

    # Deleting parent Habit fails with RESTRICT while Routine references it
    with session_local() as db:
        loaded_habit = db.scalar(select(Habit).where(Habit.id == habit_id))
        assert loaded_habit is not None
        db.delete(loaded_habit)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    # Deleting Routine cascades deletion of RoutineExercise rows
    with session_local() as db:
        loaded_routine = db.scalar(select(Routine).where(Routine.id == routine_id))
        assert loaded_routine is not None
        db.delete(loaded_routine)
        db.commit()

        remaining = db.scalars(
            select(RoutineExercise).where(RoutineExercise.routine_id == routine_id)
        ).all()
        assert remaining == []


def test_routine_rejects_nonexistent_habit_fk(test_settings: Settings) -> None:
    session_local = get_session_factory(test_settings.database_url)

    with session_local() as db:
        routine = Routine(
            actor_id="local-single-user",
            habit_id="00000000-0000-0000-0000-000000000000",
            name="Orphan Routine",
        )
        db.add(routine)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
