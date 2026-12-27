from __future__ import annotations

from datetime import UTC, date, datetime
from typing import cast

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.habit import Habit
from app.models.session_log import SessionLog
from app.schemas.habit import HabitDomain
from app.schemas.session_log import (
    SessionLogCreate,
    SessionLogCreatedResponse,
    SessionLogListResponse,
    SessionLogResponse,
)
from app.services.achievements import evaluate_and_persist_achievements
from app.services.habit import get_habit_or_raise, load_logs_by_habit_ids, to_streak_response
from app.services.streak import compute_streak


class HabitArchivedError(Exception):
    """Raised when attempting to append a Session/Log to an archived Habit."""


def to_session_log_response(log: SessionLog, habit: Habit) -> SessionLogResponse:
    """Serialize a SessionLog ORM instance with parent Habit metadata."""
    return SessionLogResponse(
        id=log.id,
        habit_id=log.habit_id,
        habit_name=habit.name,
        habit_domain=cast(HabitDomain, habit.domain),
        habit_is_archived=habit.is_archived,
        logged_at=log.logged_at,
        local_date=log.local_date,
        quantity=log.quantity,
        unit=log.unit,
        notes=log.notes,
        payload_json=log.payload_json,
    )


def create_session_log(
    db: Session,
    *,
    actor_id: str,
    habit_id: str,
    payload: SessionLogCreate,
    as_of_date: date | None = None,
) -> SessionLogCreatedResponse:
    """Append an immutable Session/Log entry and return the recalculated Streak."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=habit_id)
    if habit.is_archived:
        msg = f"Cannot log a session for archived habit '{habit_id}'."
        raise HabitArchivedError(msg)

    effective_local_date = (
        payload.local_date if payload.local_date is not None else datetime.now(UTC).date()
    )
    effective_unit = (
        payload.unit
        if payload.unit is not None
        else (habit.unit if payload.quantity is not None else None)
    )

    log = SessionLog(
        habit_id=habit.id,
        actor_id=actor_id,
        local_date=effective_local_date,
        quantity=payload.quantity,
        unit=effective_unit,
        notes=payload.notes,
        payload_json=dict(payload.payload_json),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[habit.id])
    streak_eval_date = as_of_date if as_of_date is not None else effective_local_date
    streak = compute_streak(
        habit,
        logs_by_habit.get(habit.id, []),
        as_of_date=streak_eval_date,
    )
    newly_unlocked = evaluate_and_persist_achievements(
        db,
        actor_id=actor_id,
        trigger_session_id=log.id,
        as_of_date=streak_eval_date,
    )

    return SessionLogCreatedResponse(
        session=to_session_log_response(log, habit),
        streak=to_streak_response(streak),
        newly_unlocked_achievements=newly_unlocked,
    )


def list_session_logs(
    db: Session,
    *,
    actor_id: str,
    habit_id: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = 50,
    offset: int = 0,
) -> SessionLogListResponse:
    """Return reverse-chronological immutable Session/Log entries for actor_id."""
    if habit_id is not None:
        # Validate actor ownership while permitting history reads on archived habits.
        get_habit_or_raise(db, actor_id=actor_id, habit_id=habit_id)

    filters = [SessionLog.actor_id == actor_id]
    if habit_id is not None:
        filters.append(SessionLog.habit_id == habit_id)
    if from_date is not None:
        filters.append(SessionLog.local_date >= from_date)
    if to_date is not None:
        filters.append(SessionLog.local_date <= to_date)

    total = db.scalar(select(func.count(SessionLog.id)).where(*filters)) or 0

    rows = db.execute(
        select(SessionLog, Habit)
        .join(Habit, SessionLog.habit_id == Habit.id)
        .where(*filters)
        .order_by(
            SessionLog.local_date.desc(),
            SessionLog.logged_at.desc(),
            SessionLog.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    ).all()

    items = [to_session_log_response(log, habit) for log, habit in rows]
    return SessionLogListResponse(items=items, total=total)
