from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, date, datetime
from typing import cast

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.routine import Routine, RoutineExercise
from app.models.session_log import SessionLog
from app.schemas.routine import (
    PreviousExercisePerformanceResponse,
    PreviousSetPerformanceResponse,
    PreviousWorkoutSummaryResponse,
    RoutineCreate,
    RoutineDetailResponse,
    RoutineExerciseInput,
    RoutineExerciseResponse,
    RoutineListResponse,
    RoutineResponse,
    RoutineUpdate,
    WeightUnit,
)
from app.services.habit import get_habit_or_raise, load_logs_by_habit_ids
from app.services.kettlebell import (
    PreviousWorkoutSummary,
    extract_previous_workout,
    is_kettlebell_workout_log,
)
from app.services.kettlebell_catalog import (
    get_form_cues,
    is_valid_animation_key,
    resolve_animation_key,
)


class RoutineNotFoundError(Exception):
    """Raised when a Routine does not exist or is not owned by the active actor."""


class RoutineValidationError(Exception):
    """Raised when a Routine payload violates domain constraints."""


class RoutineConflictError(Exception):
    """Raised when a Routine operation conflicts with archived parent Habit state."""


def _to_previous_workout_response(
    summary: PreviousWorkoutSummary | None,
) -> PreviousWorkoutSummaryResponse | None:
    if summary is None:
        return None
    return PreviousWorkoutSummaryResponse(
        session_id=summary.session_id,
        local_date=summary.local_date,
        logged_at=summary.logged_at,
        routine_name=summary.routine_name,
        total_volume_kg=summary.total_volume_kg,
        total_volume_lb=summary.total_volume_lb,
        exercises=[
            PreviousExercisePerformanceResponse(
                name=ex.name,
                routine_exercise_id=ex.routine_exercise_id,
                sets=[
                    PreviousSetPerformanceResponse(
                        set_number=s.set_number,
                        reps=s.reps,
                        weight=s.weight,
                        weight_unit=s.weight_unit,
                    )
                    for s in ex.sets
                ],
                total_reps=ex.total_reps,
                total_volume_kg=ex.total_volume_kg,
                total_volume_lb=ex.total_volume_lb,
            )
            for ex in summary.exercises
        ],
    )


def _compute_completion_stats(
    routine_id: str,
    logs: Sequence[SessionLog],
) -> tuple[int, date | None]:
    matching = [
        log
        for log in logs
        if is_kettlebell_workout_log(log) and log.payload_json.get("routine_id") == routine_id
    ]
    if not matching:
        return 0, None
    last_date = max(log.local_date for log in matching)
    return len(matching), last_date


def _validate_exercise_animation_keys(exercises: Sequence[RoutineExerciseInput]) -> None:
    for exercise in exercises:
        if exercise.animation_key is not None and not is_valid_animation_key(
            exercise.animation_key
        ):
            msg = f"Unknown animation_key '{exercise.animation_key}'."
            raise RoutineValidationError(msg)


def _to_exercise_responses(exercises: Sequence[RoutineExercise]) -> list[RoutineExerciseResponse]:
    ordered = sorted(exercises, key=lambda ex: ex.position)
    responses: list[RoutineExerciseResponse] = []
    for ex in ordered:
        resolved_key = resolve_animation_key(ex.name, explicit_key=ex.animation_key)
        responses.append(
            RoutineExerciseResponse(
                id=ex.id,
                position=ex.position,
                name=ex.name,
                target_sets=ex.target_sets,
                target_reps=ex.target_reps,
                target_weight=ex.target_weight,
                weight_unit=cast(WeightUnit, ex.weight_unit),
                animation_key=resolved_key,
                form_cues=list(get_form_cues(resolved_key)),
                notes=ex.notes,
            )
        )
    return responses


def to_routine_response(routine: Routine, logs: Sequence[SessionLog]) -> RoutineResponse:
    """Serialize a Routine ORM instance with derived completion metadata."""
    total_completions, last_completed_date = _compute_completion_stats(routine.id, logs)
    return RoutineResponse(
        id=routine.id,
        habit_id=routine.habit_id,
        habit_name=routine.habit.name,
        name=routine.name,
        description=routine.description,
        default_weight_unit=cast(WeightUnit, routine.default_weight_unit),
        is_archived=routine.is_archived,
        total_completions=total_completions,
        last_completed_date=last_completed_date,
        created_at=routine.created_at,
        updated_at=routine.updated_at,
        exercises=_to_exercise_responses(routine.exercises),
    )


def to_routine_detail_response(
    routine: Routine,
    logs: Sequence[SessionLog],
) -> RoutineDetailResponse:
    """Serialize a Routine ORM instance including inline previous-session performance."""
    base = to_routine_response(routine, logs)
    previous = extract_previous_workout(logs, routine.id)
    return RoutineDetailResponse(
        **base.model_dump(),
        previous_session=_to_previous_workout_response(previous),
    )


def get_routine_or_raise(db: Session, *, actor_id: str, routine_id: str) -> Routine:
    """Fetch an actor-scoped Routine with exercises and parent Habit loaded."""
    routine = db.scalar(
        select(Routine)
        .options(selectinload(Routine.exercises), selectinload(Routine.habit))
        .where(
            Routine.id == routine_id,
            Routine.actor_id == actor_id,
        )
    )
    if routine is None:
        msg = f"Routine '{routine_id}' not found."
        raise RoutineNotFoundError(msg)
    return routine


def create_routine(
    db: Session,
    *,
    actor_id: str,
    payload: RoutineCreate,
) -> RoutineDetailResponse:
    """Create a reusable Kettlebell Routine linked to an active kettlebell Habit."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=payload.habit_id)
    if habit.domain != "kettlebell":
        msg = "Routines can only be linked to habits with domain 'kettlebell'."
        raise RoutineValidationError(msg)
    if habit.is_archived:
        msg = f"Cannot create a routine for archived habit '{habit.id}'."
        raise RoutineConflictError(msg)

    _validate_exercise_animation_keys(payload.exercises)

    routine = Routine(
        actor_id=actor_id,
        habit_id=habit.id,
        name=payload.name,
        description=payload.description,
        default_weight_unit=payload.default_weight_unit,
        exercises=[
            RoutineExercise(
                position=idx,
                name=ex.name,
                target_sets=ex.target_sets,
                target_reps=ex.target_reps,
                target_weight=ex.target_weight,
                weight_unit=ex.weight_unit,
                animation_key=ex.animation_key,
                notes=ex.notes,
            )
            for idx, ex in enumerate(payload.exercises)
        ],
    )
    db.add(routine)
    db.commit()

    loaded = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine.id)
    return to_routine_detail_response(loaded, [])


def list_routines(
    db: Session,
    *,
    actor_id: str,
    include_archived: bool = False,
    habit_id: str | None = None,
) -> RoutineListResponse:
    """List actor-scoped Kettlebell Routines with derived completion counts."""
    stmt = (
        select(Routine)
        .options(selectinload(Routine.exercises), selectinload(Routine.habit))
        .where(Routine.actor_id == actor_id)
    )
    if not include_archived:
        stmt = stmt.where(Routine.is_archived.is_(False))
    if habit_id is not None:
        stmt = stmt.where(Routine.habit_id == habit_id)
    stmt = stmt.order_by(Routine.created_at.asc(), Routine.id.asc())

    routines = db.scalars(stmt).all()
    habit_ids = list({routine.habit_id for routine in routines})
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=habit_ids)

    items = [
        to_routine_response(routine, logs_by_habit.get(routine.habit_id, []))
        for routine in routines
    ]
    return RoutineListResponse(items=items, total=len(items))


def get_routine_detail(
    db: Session,
    *,
    actor_id: str,
    routine_id: str,
) -> RoutineDetailResponse:
    """Retrieve a single Routine with ordered exercises and inline previous-session summary."""
    routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine_id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[routine.habit_id])
    return to_routine_detail_response(routine, logs_by_habit.get(routine.habit_id, []))


def update_routine(
    db: Session,
    *,
    actor_id: str,
    routine_id: str,
    payload: RoutineUpdate,
) -> RoutineDetailResponse:
    """Partially update a Routine template and/or replace its ordered exercises."""
    routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine_id)
    fields_set = payload.model_fields_set

    if "name" in fields_set:
        if payload.name is None:
            msg = "name cannot be null."
            raise RoutineValidationError(msg)
        routine.name = payload.name

    if "description" in fields_set:
        routine.description = payload.description

    if "default_weight_unit" in fields_set:
        if payload.default_weight_unit is None:
            msg = "default_weight_unit cannot be null."
            raise RoutineValidationError(msg)
        routine.default_weight_unit = payload.default_weight_unit

    if "exercises" in fields_set:
        if not payload.exercises:
            msg = "exercises must contain at least one exercise."
            raise RoutineValidationError(msg)
        _validate_exercise_animation_keys(payload.exercises)
        routine.exercises = [
            RoutineExercise(
                position=idx,
                name=ex.name,
                target_sets=ex.target_sets,
                target_reps=ex.target_reps,
                target_weight=ex.target_weight,
                weight_unit=ex.weight_unit,
                animation_key=ex.animation_key,
                notes=ex.notes,
            )
            for idx, ex in enumerate(payload.exercises)
        ]

    routine.updated_at = datetime.now(UTC)
    db.commit()

    loaded = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine.id)
    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[loaded.habit_id])
    return to_routine_detail_response(loaded, logs_by_habit.get(loaded.habit_id, []))


def archive_routine(
    db: Session,
    *,
    actor_id: str,
    routine_id: str,
) -> RoutineDetailResponse:
    """Archive a Routine template while preserving historical Session/Log records."""
    routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine_id)
    if not routine.is_archived:
        routine.is_archived = True
        routine.updated_at = datetime.now(UTC)
        db.commit()
        routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine.id)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[routine.habit_id])
    return to_routine_detail_response(routine, logs_by_habit.get(routine.habit_id, []))


def restore_routine(
    db: Session,
    *,
    actor_id: str,
    routine_id: str,
) -> RoutineDetailResponse:
    """Restore an archived Routine template back to active status."""
    routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine_id)
    if routine.is_archived:
        routine.is_archived = False
        routine.updated_at = datetime.now(UTC)
        db.commit()
        routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine.id)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[routine.habit_id])
    return to_routine_detail_response(routine, logs_by_habit.get(routine.habit_id, []))
