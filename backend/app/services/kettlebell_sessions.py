from __future__ import annotations

from datetime import UTC, date, datetime
from typing import cast

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.habit import Habit
from app.models.session_log import SessionLog
from app.schemas.kettlebell import (
    DailyWorkoutSessionCreate,
    KettlebellHistoryResponse,
    KettlebellWorkoutSummaryResponse,
    RoutineSessionCreate,
    RoutineSessionCreatedResponse,
    VolumeTrendPointResponse,
    WorkoutExerciseResponse,
    WorkoutSetResponse,
    WorkoutSource,
)
from app.schemas.routine import WeightUnit
from app.services.achievements import evaluate_and_persist_achievements
from app.services.habit import get_habit_or_raise, load_logs_by_habit_ids, to_streak_response
from app.services.kettlebell import (
    ComputedWorkoutTotals,
    PerformedExerciseInput,
    PerformedSetInput,
    build_kettlebell_payload,
    compute_volume_trends,
    compute_workout_totals,
    from_kg,
    is_kettlebell_workout_log,
    round_metric,
    to_kg,
)
from app.services.routine import RoutineConflictError, RoutineValidationError, get_routine_or_raise
from app.services.session_log import to_session_log_response
from app.services.streak import compute_streak


def _as_weight_unit(raw: object) -> WeightUnit:
    if raw == "lb":
        return "lb"
    return "kg"


def _as_float(raw: object, default: float = 0.0) -> float:
    if isinstance(raw, int | float):
        return float(raw)
    return default


def _as_int(raw: object, default: int = 0) -> int:
    if isinstance(raw, int):
        return raw
    return default


def _as_optional_duration(raw: object) -> int | None:
    if isinstance(raw, int) and not isinstance(raw, bool) and raw >= 1:
        return raw
    return None


def _as_workout_source(raw: object) -> WorkoutSource:
    if raw == "daily_generated":
        return "daily_generated"
    return "routine"


def _to_workout_summary_from_totals(
    *,
    log: SessionLog,
    habit: Habit,
    routine_id: str | None,
    routine_name: str,
    totals: ComputedWorkoutTotals,
    display_unit: WeightUnit,
    source: WorkoutSource = "routine",
    duration_minutes: int | None = None,
) -> KettlebellWorkoutSummaryResponse:
    display_volume = totals.total_volume_kg if display_unit == "kg" else totals.total_volume_lb
    return KettlebellWorkoutSummaryResponse(
        session_id=log.id,
        habit_id=log.habit_id,
        habit_name=habit.name,
        routine_id=routine_id,
        routine_name=routine_name,
        source=source,
        duration_minutes=duration_minutes,
        local_date=log.local_date,
        logged_at=log.logged_at,
        notes=log.notes,
        total_sets=totals.total_sets,
        total_reps=totals.total_reps,
        total_volume_kg=totals.total_volume_kg,
        total_volume_lb=totals.total_volume_lb,
        display_unit=display_unit,
        display_volume=display_volume,
        exercises=[
            WorkoutExerciseResponse(
                name=ex.name,
                routine_exercise_id=ex.routine_exercise_id,
                notes=ex.notes,
                sets=[
                    WorkoutSetResponse(
                        set_number=s.set_number,
                        reps=s.reps,
                        weight=s.weight,
                        weight_unit=s.weight_unit,
                        volume_kg=s.volume_kg,
                        volume_lb=s.volume_lb,
                    )
                    for s in ex.sets
                ],
                total_sets=ex.total_sets,
                total_reps=ex.total_reps,
                total_volume_kg=ex.total_volume_kg,
                total_volume_lb=ex.total_volume_lb,
            )
            for ex in totals.exercises
        ],
    )


def _to_workout_summary_from_log(
    log: SessionLog,
    habit: Habit,
    *,
    display_unit: WeightUnit,
) -> KettlebellWorkoutSummaryResponse:
    payload = log.payload_json
    raw_routine_id = payload.get("routine_id")
    routine_id = raw_routine_id if isinstance(raw_routine_id, str) else None
    routine_name = str(payload.get("routine_name", "Kettlebell Workout"))

    raw_exercises = payload.get("exercises")
    exercise_list = raw_exercises if isinstance(raw_exercises, list) else []

    parsed_exercises: list[WorkoutExerciseResponse] = []
    for raw_ex in exercise_list:
        if not isinstance(raw_ex, dict):
            continue
        raw_sets = raw_ex.get("sets")
        set_list = raw_sets if isinstance(raw_sets, list) else []
        parsed_sets: list[WorkoutSetResponse] = []
        for idx, raw_set in enumerate(set_list, start=1):
            if not isinstance(raw_set, dict):
                continue
            reps = _as_int(raw_set.get("reps"), 0)
            weight = _as_float(raw_set.get("weight"), 0.0)
            weight_unit = _as_weight_unit(raw_set.get("weight_unit"))
            fallback_vol_kg = reps * to_kg(weight, weight_unit) if weight >= 0 else 0.0
            vol_kg = _as_float(raw_set.get("volume_kg"), round_metric(fallback_vol_kg))
            vol_lb = _as_float(
                raw_set.get("volume_lb"),
                round_metric(from_kg(vol_kg, "lb")),
            )
            parsed_sets.append(
                WorkoutSetResponse(
                    set_number=_as_int(raw_set.get("set_number"), idx),
                    reps=reps,
                    weight=round_metric(weight),
                    weight_unit=weight_unit,
                    volume_kg=round_metric(vol_kg),
                    volume_lb=round_metric(vol_lb),
                )
            )

        ex_vol_kg = _as_float(
            raw_ex.get("total_volume_kg"),
            round_metric(sum(s.volume_kg for s in parsed_sets)),
        )
        ex_vol_lb = _as_float(
            raw_ex.get("total_volume_lb"),
            round_metric(from_kg(ex_vol_kg, "lb")),
        )
        raw_ex_id = raw_ex.get("routine_exercise_id")
        raw_ex_notes = raw_ex.get("notes")
        parsed_exercises.append(
            WorkoutExerciseResponse(
                name=str(raw_ex.get("name", "")),
                routine_exercise_id=raw_ex_id if isinstance(raw_ex_id, str) else None,
                notes=raw_ex_notes if isinstance(raw_ex_notes, str) else None,
                sets=parsed_sets,
                total_sets=_as_int(raw_ex.get("total_sets"), len(parsed_sets)),
                total_reps=_as_int(
                    raw_ex.get("total_reps"),
                    sum(s.reps for s in parsed_sets),
                ),
                total_volume_kg=round_metric(ex_vol_kg),
                total_volume_lb=round_metric(ex_vol_lb),
            )
        )

    total_vol_kg = _as_float(payload.get("total_volume_kg"), log.quantity or 0.0)
    total_vol_lb = _as_float(
        payload.get("total_volume_lb"),
        round_metric(from_kg(total_vol_kg, "lb")),
    )
    total_sets = _as_int(payload.get("total_sets"), sum(ex.total_sets for ex in parsed_exercises))
    total_reps = _as_int(payload.get("total_reps"), sum(ex.total_reps for ex in parsed_exercises))

    return KettlebellWorkoutSummaryResponse(
        session_id=log.id,
        habit_id=log.habit_id,
        habit_name=habit.name,
        routine_id=routine_id,
        routine_name=routine_name,
        source=_as_workout_source(payload.get("source")),
        duration_minutes=_as_optional_duration(payload.get("duration_minutes")),
        local_date=log.local_date,
        logged_at=log.logged_at,
        notes=log.notes,
        total_sets=total_sets,
        total_reps=total_reps,
        total_volume_kg=round_metric(total_vol_kg),
        total_volume_lb=round_metric(total_vol_lb),
        display_unit=display_unit,
        display_volume=round_metric(from_kg(total_vol_kg, display_unit)),
        exercises=parsed_exercises,
    )


def complete_routine_session(
    db: Session,
    *,
    actor_id: str,
    routine_id: str,
    payload: RoutineSessionCreate,
    as_of_date: date | None = None,
) -> RoutineSessionCreatedResponse:
    """Persist a completed guided Kettlebell workout as an immutable Session/Log."""
    routine = get_routine_or_raise(db, actor_id=actor_id, routine_id=routine_id)
    if routine.is_archived:
        msg = f"Cannot log a workout for archived routine '{routine_id}'."
        raise RoutineConflictError(msg)
    if routine.habit.is_archived:
        msg = f"Cannot log a workout for archived habit '{routine.habit_id}'."
        raise RoutineConflictError(msg)

    performed_exercises = [
        PerformedExerciseInput(
            name=ex.name,
            routine_exercise_id=ex.routine_exercise_id,
            notes=ex.notes,
            sets=tuple(
                PerformedSetInput(
                    reps=s.reps,
                    weight=s.weight,
                    weight_unit=s.weight_unit,
                )
                for s in ex.sets
            ),
        )
        for ex in payload.exercises
    ]
    totals = compute_workout_totals(performed_exercises)
    default_unit = cast(WeightUnit, routine.default_weight_unit)

    effective_local_date = (
        payload.local_date if payload.local_date is not None else datetime.now(UTC).date()
    )
    payload_json = build_kettlebell_payload(
        routine_id=routine.id,
        routine_name=routine.name,
        default_weight_unit=default_unit,
        totals=totals,
        source="routine",
        duration_minutes=payload.duration_minutes,
    )

    log = SessionLog(
        habit_id=routine.habit_id,
        actor_id=actor_id,
        local_date=effective_local_date,
        quantity=totals.total_volume_kg,
        unit="kg",
        notes=payload.notes,
        payload_json=payload_json,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    logs_by_habit = load_logs_by_habit_ids(db, actor_id=actor_id, habit_ids=[routine.habit_id])
    streak_eval_date = as_of_date if as_of_date is not None else effective_local_date
    streak = compute_streak(
        routine.habit,
        logs_by_habit.get(routine.habit_id, []),
        as_of_date=streak_eval_date,
    )

    workout = _to_workout_summary_from_totals(
        log=log,
        habit=routine.habit,
        routine_id=routine.id,
        routine_name=routine.name,
        totals=totals,
        display_unit=default_unit,
        source="routine",
        duration_minutes=payload.duration_minutes,
    )

    newly_unlocked = evaluate_and_persist_achievements(
        db,
        actor_id=actor_id,
        trigger_session_id=log.id,
        as_of_date=streak_eval_date,
        display_unit=default_unit,
    )

    return RoutineSessionCreatedResponse(
        session=to_session_log_response(log, routine.habit),
        workout=workout,
        streak=to_streak_response(streak),
        newly_unlocked_achievements=newly_unlocked,
    )


def complete_daily_workout_session(
    db: Session,
    *,
    actor_id: str,
    payload: DailyWorkoutSessionCreate,
    as_of_date: date | None = None,
) -> RoutineSessionCreatedResponse:
    """Persist a completed generated daily Kettlebell workout as an immutable Session/Log."""
    habit = get_habit_or_raise(db, actor_id=actor_id, habit_id=payload.habit_id)
    if habit.domain != "kettlebell":
        msg = "Daily Kettlebell workouts can only be logged against a 'kettlebell' habit."
        raise RoutineValidationError(msg)
    if habit.is_archived:
        msg = f"Cannot log a workout for archived habit '{habit.id}'."
        raise RoutineConflictError(msg)

    performed_exercises = [
        PerformedExerciseInput(
            name=ex.name,
            routine_exercise_id=ex.routine_exercise_id,
            notes=ex.notes,
            sets=tuple(
                PerformedSetInput(
                    reps=s.reps,
                    weight=s.weight,
                    weight_unit=s.weight_unit,
                )
                for s in ex.sets
            ),
        )
        for ex in payload.exercises
    ]
    totals = compute_workout_totals(performed_exercises)
    effective_local_date = (
        payload.local_date if payload.local_date is not None else datetime.now(UTC).date()
    )
    payload_json = build_kettlebell_payload(
        routine_id=None,
        routine_name=payload.workout_name,
        default_weight_unit=payload.weight_unit,
        totals=totals,
        source="daily_generated",
        duration_minutes=payload.duration_minutes,
        workout_key=payload.workout_key,
    )

    log = SessionLog(
        habit_id=habit.id,
        actor_id=actor_id,
        local_date=effective_local_date,
        quantity=totals.total_volume_kg,
        unit="kg",
        notes=payload.notes,
        payload_json=payload_json,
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

    workout = _to_workout_summary_from_totals(
        log=log,
        habit=habit,
        routine_id=None,
        routine_name=payload.workout_name,
        totals=totals,
        display_unit=payload.weight_unit,
        source="daily_generated",
        duration_minutes=payload.duration_minutes,
    )

    newly_unlocked = evaluate_and_persist_achievements(
        db,
        actor_id=actor_id,
        trigger_session_id=log.id,
        as_of_date=streak_eval_date,
        display_unit=payload.weight_unit,
    )

    return RoutineSessionCreatedResponse(
        session=to_session_log_response(log, habit),
        workout=workout,
        streak=to_streak_response(streak),
        newly_unlocked_achievements=newly_unlocked,
    )


def get_kettlebell_history(
    db: Session,
    *,
    actor_id: str,
    routine_id: str | None = None,
    habit_id: str | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    display_unit: WeightUnit = "kg",
    limit: int = 50,
) -> KettlebellHistoryResponse:
    """Return actor-scoped Kettlebell workout history and server-computed volume trends."""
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
        if not is_kettlebell_workout_log(log):
            continue
        if routine_id is not None and log.payload_json.get("routine_id") != routine_id:
            continue
        matching_rows.append((log, habit))

    matching_logs = [log for log, _ in matching_rows]
    trends = compute_volume_trends(matching_logs, display_unit=display_unit)

    items = [
        _to_workout_summary_from_log(log, habit, display_unit=display_unit)
        for log, habit in matching_rows[:limit]
    ]

    return KettlebellHistoryResponse(
        display_unit=trends.display_unit,
        total_sessions=trends.total_sessions,
        total_sets=trends.total_sets,
        total_reps=trends.total_reps,
        cumulative_volume=trends.cumulative_volume,
        cumulative_volume_kg=trends.cumulative_volume_kg,
        cumulative_volume_lb=trends.cumulative_volume_lb,
        trend_points=[
            VolumeTrendPointResponse(
                session_id=pt.session_id,
                local_date=pt.local_date,
                routine_id=pt.routine_id,
                routine_name=pt.routine_name,
                session_volume=pt.session_volume,
                cumulative_volume=pt.cumulative_volume,
                total_reps=pt.total_reps,
                total_sets=pt.total_sets,
            )
            for pt in trends.trend_points
        ],
        items=items,
    )
