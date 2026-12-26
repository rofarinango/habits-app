from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, date, datetime
from typing import cast

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.habit import Habit
from app.models.session_log import SessionLog
from app.schemas.habit import (
    FrequencyType,
    HabitCreate,
    HabitDomain,
    HabitListResponse,
    HabitResponse,
    HabitUpdate,
    StreakSummaryResponse,
)
from app.services.streak import StreakSummary, compute_streak


class HabitNotFoundError(Exception):
    """Raised when a Habit does not exist or is not owned by the active actor."""


class HabitValidationError(Exception):
    """Raised when a Habit mutation results in an invalid schedule or configuration."""


def resolve_as_of_date(as_of_date: date | None) -> date:
    """Return explicit as_of_date or default to UTC today."""
    return as_of_date if as_of_date is not None else datetime.now(UTC).date()


def to_streak_response(summary: StreakSummary) -> StreakSummaryResponse:
    """Convert pure StreakSummary dataclass into its Pydantic API schema."""
    return StreakSummaryResponse(
        current_streak=summary.current_streak,
        longest_streak=summary.longest_streak,
        completed_today=summary.completed_today,
        total_sessions=summary.total_sessions,
        last_completed_date=summary.last_completed_date,
    )


def to_habit_response(
    habit: Habit,
    logs: Sequence[SessionLog],
    *,
    as_of_date: date,
) -> HabitResponse:
    """Serialize a Habit ORM model enriched with deterministic server-computed Streak."""
    streak = compute_streak(habit, logs, as_of_date=as_of_date)
    return HabitResponse(
        id=habit.id,
        name=habit.name,
        description=habit.description,
        domain=cast(HabitDomain, habit.domain),
        frequency_type=cast(FrequencyType, habit.frequency_type),
        target_weekdays=habit.target_weekdays,
        target_value=habit.target_value,
        unit=habit.unit,
        config_json=habit.config_json,
        is_archived=habit.is_archived,
        created_at=habit.created_at,
        updated_at=habit.updated_at,
        streak=to_streak_response(streak),
    )


def get_habit_or_raise(db: Session, *, actor_id: str, habit_id: str) -> Habit:
    """Fetch an actor-scoped Habit or raise HabitNotFoundError."""
    habit = db.scalar(
        select(Habit).where(
            Habit.id == habit_id,
            Habit.actor_id == actor_id,
        )
    )
    if habit is None:
        msg = f"Habit '{habit_id}' not found."
        raise HabitNotFoundError(msg)
    return habit


def load_logs_by_habit_ids(
    db: Session,
    *,
    actor_id: str,
    habit_ids: Sequence[str],
) -> dict[str, list[SessionLog]]:
    """Batch-load SessionLog records grouped by habit_id for the given actor."""
    if not habit_ids:
        return {}
    rows = db.scalars(
        select(SessionLog)
        .where(
            SessionLog.actor_id == actor_id,
            SessionLog.habit_id.in_(habit_ids),
        )
        .order_by(SessionLog.local_date.asc(), SessionLog.logged_at.asc())
    ).all()
    grouped: dict[str, list[SessionLog]] = {habit_id: [] for habit_id in habit_ids}
    for row in rows:
        grouped[row.habit_id].append(row)
    return grouped


def create_habit(
    db: Session,
    *,
    actor_id: str,
    payload: HabitCreate,
    as_of_date: date | None = None,
) -> HabitResponse:
    """Persist a new Habit for actor_id and return it with initialized Streak."""
    habit = Habit(
        actor_id=actor_id,
        name=payload.name,
        description=payload.description,
        domain=payload.domain,
        frequency_type=payload.frequency_type,
        target_weekdays=payload.target_weekdays,
        target_value=payload.target_value,
        unit=payload.unit,
        config_json=dict(payload.config_json),
    )
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return to_habit_response(habit, [], as_of_date=resolve_as_of_date(as_of_date))


def list_habits(
    db: Session,
    *,
    actor_id: str,
    include_archived: bool = False,
    domain: HabitDomain | None = None,
    as_of_date: date | None = None,
) -> HabitListResponse:
    """List actor-scoped Habits enriched with server-computed Streak metrics."""
    effective_date = resolve_as_of_date(as_of_date)
    stmt = select(Habit).where(Habit.actor_id == actor_id)
    if not include_archived:
        stmt = stmt.where(Habit.is_archived.is_(False))
    if domain is not None:
        stmt = stmt.where(Habit.domain == domain)
    stmt = stmt.order_by(Habit.created_at.asc(), Habit.id.asc())

    habits = db.scalars(stmt).all()
    logs_by_habit = load_logs_by_habit_ids(
        db,
        actor_id=actor_id,
        habit_ids=[habit.id for habit in habits],
    )
    items = [
        to_habit_response(habit, logs_by_habit.get(habit.id, []), as_of_date=effective_date)
        for habit in habits
    ]
    return HabitListResponse(items=items, total=len(items))


def get_habit(
    db: Session,
    *,
    actor_id: str,
    habit_id: str,
    as_of_date: date | None = None,
) -> HabitResponse:
    """Retrieve a single actor-scoped Habit with server-computed Streak metrics."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=habit_id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[habit.id])
    return to_habit_response(
        habit,
        logs_by_habit.get(habit.id, []),
        as_of_date=resolve_as_of_date(as_of_date),
    )


def update_habit(
    db: Session,
    *,
    actor_id: str,
    habit_id: str,
    payload: HabitUpdate,
    as_of_date: date | None = None,
) -> HabitResponse:
    """Partially update an actor-scoped Habit while enforcing schedule invariants."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=habit_id)
    fields_set = payload.model_fields_set

    if "name" in fields_set:
        if payload.name is None:
            msg = "name cannot be null."
            raise HabitValidationError(msg)
        habit.name = payload.name

    if "description" in fields_set:
        habit.description = payload.description

    if "domain" in fields_set:
        if payload.domain is None:
            msg = "domain cannot be null."
            raise HabitValidationError(msg)
        habit.domain = payload.domain

    next_frequency = habit.frequency_type
    if "frequency_type" in fields_set:
        if payload.frequency_type is None:
            msg = "frequency_type cannot be null."
            raise HabitValidationError(msg)
        next_frequency = payload.frequency_type

    next_weekdays = habit.target_weekdays
    if "target_weekdays" in fields_set:
        next_weekdays = payload.target_weekdays
    elif next_frequency == "daily":
        # Switching from weekly_days to daily clears prior weekdays automatically.
        next_weekdays = None

    if next_frequency == "weekly_days":
        if not next_weekdays:
            msg = (
                "target_weekdays must contain at least one weekday when "
                "frequency_type is 'weekly_days'."
            )
            raise HabitValidationError(msg)
    elif next_weekdays is not None:
        msg = "target_weekdays must be omitted or null when frequency_type is 'daily'."
        raise HabitValidationError(msg)

    habit.frequency_type = next_frequency
    habit.target_weekdays = next_weekdays

    if "target_value" in fields_set:
        habit.target_value = payload.target_value

    if "unit" in fields_set:
        habit.unit = payload.unit

    if "config_json" in fields_set:
        if payload.config_json is None:
            msg = "config_json cannot be null."
            raise HabitValidationError(msg)
        habit.config_json = dict(payload.config_json)

    habit.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(habit)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[habit.id])
    return to_habit_response(
        habit,
        logs_by_habit.get(habit.id, []),
        as_of_date=resolve_as_of_date(as_of_date),
    )


def archive_habit(
    db: Session,
    *,
    actor_id: str,
    habit_id: str,
    as_of_date: date | None = None,
) -> HabitResponse:
    """Soft-archive a Habit so historical Session/Log entries remain preserved."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=habit_id)
    if not habit.is_archived:
        habit.is_archived = True
        habit.updated_at = datetime.now(UTC)
        db.commit()
        db.refresh(habit)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[habit.id])
    return to_habit_response(
        habit,
        logs_by_habit.get(habit.id, []),
        as_of_date=resolve_as_of_date(as_of_date),
    )


def restore_habit(
    db: Session,
    *,
    actor_id: str,
    habit_id: str,
    as_of_date: date | None = None,
) -> HabitResponse:
    """Restore an archived Habit back to active status."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=habit_id)
    if habit.is_archived:
        habit.is_archived = False
        habit.updated_at = datetime.now(UTC)
        db.commit()
        db.refresh(habit)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[habit.id])
    return to_habit_response(
        habit,
        logs_by_habit.get(habit.id, []),
        as_of_date=resolve_as_of_date(as_of_date),
    )
