from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, Literal, Protocol

WeightUnit = Literal["kg", "lb"]

KETTLEBELL_WORKOUT_KIND = "kettlebell_workout"
LB_TO_KG = 0.45359237


class KettlebellSessionLogLike(Protocol):
    """Minimal structural interface for immutable Session/Log rows."""

    id: str
    local_date: date
    logged_at: datetime
    quantity: float | None
    payload_json: dict[str, Any]


@dataclass(frozen=True, slots=True)
class PerformedSetInput:
    """Single performed set entered during a guided Kettlebell workout."""

    reps: int
    weight: float
    weight_unit: WeightUnit


@dataclass(frozen=True, slots=True)
class PerformedExerciseInput:
    """Performed exercise containing one or more completed sets."""

    name: str
    sets: tuple[PerformedSetInput, ...]
    routine_exercise_id: str | None = None
    notes: str | None = None


@dataclass(frozen=True, slots=True)
class ComputedSet:
    """Normalized set metrics in both kg and lb."""

    set_number: int
    reps: int
    weight: float
    weight_unit: WeightUnit
    volume_kg: float
    volume_lb: float


@dataclass(frozen=True, slots=True)
class ComputedExerciseSummary:
    """Normalized exercise summary derived from performed sets."""

    name: str
    routine_exercise_id: str | None
    notes: str | None
    sets: tuple[ComputedSet, ...]
    total_sets: int
    total_reps: int
    total_volume_kg: float
    total_volume_lb: float


@dataclass(frozen=True, slots=True)
class ComputedWorkoutTotals:
    """Normalized workout totals across all performed exercises."""

    exercises: tuple[ComputedExerciseSummary, ...]
    total_sets: int
    total_reps: int
    total_volume_kg: float
    total_volume_lb: float


@dataclass(frozen=True, slots=True)
class PreviousSetPerformance:
    """Single set recorded in a previous Kettlebell workout."""

    set_number: int
    reps: int
    weight: float
    weight_unit: WeightUnit


@dataclass(frozen=True, slots=True)
class PreviousExercisePerformance:
    """Previous session performance for an exercise to support progressive overload."""

    name: str
    routine_exercise_id: str | None
    sets: tuple[PreviousSetPerformance, ...]
    total_reps: int
    total_volume_kg: float
    total_volume_lb: float


@dataclass(frozen=True, slots=True)
class PreviousWorkoutSummary:
    """Most recent completed workout snapshot for a given Routine."""

    session_id: str
    local_date: date
    logged_at: datetime
    routine_name: str
    total_volume_kg: float
    total_volume_lb: float
    exercises: tuple[PreviousExercisePerformance, ...]


@dataclass(frozen=True, slots=True)
class VolumeTrendPoint:
    """Single chronological workout point with session and running cumulative volume."""

    session_id: str
    local_date: date
    routine_id: str | None
    routine_name: str
    session_volume: float
    cumulative_volume: float
    total_reps: int
    total_sets: int


@dataclass(frozen=True, slots=True)
class VolumeTrendSummary:
    """Server-computed cumulative volume trends in the requested display unit."""

    display_unit: WeightUnit
    total_sessions: int
    total_sets: int
    total_reps: int
    cumulative_volume: float
    cumulative_volume_kg: float
    cumulative_volume_lb: float
    trend_points: tuple[VolumeTrendPoint, ...]


def to_kg(weight: float, unit: WeightUnit) -> float:
    """Convert weight from kg or lb into canonical kilograms."""
    if weight < 0:
        msg = "weight must be non-negative."
        raise ValueError(msg)
    if unit == "kg":
        return float(weight)
    if unit == "lb":
        return float(weight) * LB_TO_KG
    msg = f"Unsupported weight unit: {unit!r}"
    raise ValueError(msg)


def from_kg(weight_kg: float, target_unit: WeightUnit) -> float:
    """Convert canonical kilograms into the requested display unit (kg or lb)."""
    if weight_kg < 0:
        msg = "weight_kg must be non-negative."
        raise ValueError(msg)
    if target_unit == "kg":
        return float(weight_kg)
    if target_unit == "lb":
        return float(weight_kg) / LB_TO_KG
    msg = f"Unsupported weight unit: {target_unit!r}"
    raise ValueError(msg)


def round_metric(value: float, digits: int = 2) -> float:
    """Round a numeric metric deterministically for API serialization."""
    return round(float(value), digits)


def compute_workout_totals(
    exercises: Sequence[PerformedExerciseInput],
) -> ComputedWorkoutTotals:
    """Compute exact normalized kg/lb volume and rep/set totals for a workout."""
    computed_exercises: list[ComputedExerciseSummary] = []
    workout_sets = 0
    workout_reps = 0
    workout_volume_kg_raw = 0.0

    for exercise in exercises:
        computed_sets: list[ComputedSet] = []
        exercise_reps = 0
        exercise_volume_kg_raw = 0.0

        for idx, performed_set in enumerate(exercise.sets, start=1):
            if performed_set.reps < 1:
                msg = "reps must be at least 1."
                raise ValueError(msg)
            set_kg_raw = performed_set.reps * to_kg(performed_set.weight, performed_set.weight_unit)
            set_lb_raw = from_kg(set_kg_raw, "lb")

            computed_sets.append(
                ComputedSet(
                    set_number=idx,
                    reps=performed_set.reps,
                    weight=round_metric(performed_set.weight),
                    weight_unit=performed_set.weight_unit,
                    volume_kg=round_metric(set_kg_raw),
                    volume_lb=round_metric(set_lb_raw),
                )
            )
            exercise_reps += performed_set.reps
            exercise_volume_kg_raw += set_kg_raw

        computed_exercises.append(
            ComputedExerciseSummary(
                name=exercise.name,
                routine_exercise_id=exercise.routine_exercise_id,
                notes=exercise.notes,
                sets=tuple(computed_sets),
                total_sets=len(computed_sets),
                total_reps=exercise_reps,
                total_volume_kg=round_metric(exercise_volume_kg_raw),
                total_volume_lb=round_metric(from_kg(exercise_volume_kg_raw, "lb")),
            )
        )
        workout_sets += len(computed_sets)
        workout_reps += exercise_reps
        workout_volume_kg_raw += exercise_volume_kg_raw

    return ComputedWorkoutTotals(
        exercises=tuple(computed_exercises),
        total_sets=workout_sets,
        total_reps=workout_reps,
        total_volume_kg=round_metric(workout_volume_kg_raw),
        total_volume_lb=round_metric(from_kg(workout_volume_kg_raw, "lb")),
    )


def build_kettlebell_payload(
    *,
    routine_id: str | None,
    routine_name: str,
    default_weight_unit: WeightUnit,
    totals: ComputedWorkoutTotals,
    source: Literal["routine", "daily_generated"] = "routine",
    duration_minutes: int | None = None,
    workout_key: str | None = None,
) -> dict[str, Any]:
    """Serialize normalized workout actuals into immutable session_logs.payload_json."""
    payload: dict[str, Any] = {
        "kind": KETTLEBELL_WORKOUT_KIND,
        "source": source,
        "routine_id": routine_id,
        "routine_name": routine_name,
        "duration_minutes": duration_minutes,
        "weight_unit": default_weight_unit,
        "total_sets": totals.total_sets,
        "total_reps": totals.total_reps,
        "total_volume_kg": totals.total_volume_kg,
        "total_volume_lb": totals.total_volume_lb,
        "exercises": [
            {
                "name": exercise.name,
                "routine_exercise_id": exercise.routine_exercise_id,
                "notes": exercise.notes,
                "total_sets": exercise.total_sets,
                "total_reps": exercise.total_reps,
                "total_volume_kg": exercise.total_volume_kg,
                "total_volume_lb": exercise.total_volume_lb,
                "sets": [
                    {
                        "set_number": s.set_number,
                        "reps": s.reps,
                        "weight": s.weight,
                        "weight_unit": s.weight_unit,
                        "volume_kg": s.volume_kg,
                        "volume_lb": s.volume_lb,
                    }
                    for s in exercise.sets
                ],
            }
            for exercise in totals.exercises
        ],
    }
    if workout_key is not None:
        payload["workout_key"] = workout_key
    return payload


def is_kettlebell_workout_log(log: KettlebellSessionLogLike) -> bool:
    """Return True if a SessionLog represents a completed Kettlebell workout."""
    payload = log.payload_json
    return isinstance(payload, dict) and payload.get("kind") == KETTLEBELL_WORKOUT_KIND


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


def extract_previous_workout(
    logs: Sequence[KettlebellSessionLogLike],
    routine_id: str,
) -> PreviousWorkoutSummary | None:
    """Extract the most recent completed workout snapshot for routine_id."""
    matching = [
        log
        for log in logs
        if is_kettlebell_workout_log(log) and log.payload_json.get("routine_id") == routine_id
    ]
    if not matching:
        return None

    latest = max(matching, key=lambda entry: (entry.local_date, entry.logged_at, entry.id))
    payload = latest.payload_json
    raw_exercises = payload.get("exercises")
    exercise_list = raw_exercises if isinstance(raw_exercises, list) else []

    parsed_exercises: list[PreviousExercisePerformance] = []
    for raw_ex in exercise_list:
        if not isinstance(raw_ex, dict):
            continue
        raw_sets = raw_ex.get("sets")
        set_list = raw_sets if isinstance(raw_sets, list) else []
        parsed_sets: list[PreviousSetPerformance] = []
        for idx, raw_set in enumerate(set_list, start=1):
            if not isinstance(raw_set, dict):
                continue
            parsed_sets.append(
                PreviousSetPerformance(
                    set_number=_as_int(raw_set.get("set_number"), idx),
                    reps=_as_int(raw_set.get("reps"), 0),
                    weight=_as_float(raw_set.get("weight"), 0.0),
                    weight_unit=_as_weight_unit(raw_set.get("weight_unit")),
                )
            )

        vol_kg = _as_float(raw_ex.get("total_volume_kg"), 0.0)
        vol_lb = _as_float(raw_ex.get("total_volume_lb"), round_metric(from_kg(vol_kg, "lb")))
        raw_ex_id = raw_ex.get("routine_exercise_id")
        parsed_exercises.append(
            PreviousExercisePerformance(
                name=str(raw_ex.get("name", "")),
                routine_exercise_id=str(raw_ex_id) if isinstance(raw_ex_id, str) else None,
                sets=tuple(parsed_sets),
                total_reps=_as_int(raw_ex.get("total_reps"), sum(s.reps for s in parsed_sets)),
                total_volume_kg=round_metric(vol_kg),
                total_volume_lb=round_metric(vol_lb),
            )
        )

    total_vol_kg = _as_float(payload.get("total_volume_kg"), latest.quantity or 0.0)
    total_vol_lb = _as_float(
        payload.get("total_volume_lb"),
        round_metric(from_kg(total_vol_kg, "lb")),
    )

    return PreviousWorkoutSummary(
        session_id=latest.id,
        local_date=latest.local_date,
        logged_at=latest.logged_at,
        routine_name=str(payload.get("routine_name", "")),
        total_volume_kg=round_metric(total_vol_kg),
        total_volume_lb=round_metric(total_vol_lb),
        exercises=tuple(parsed_exercises),
    )


def compute_volume_trends(
    logs: Sequence[KettlebellSessionLogLike],
    display_unit: WeightUnit = "kg",
) -> VolumeTrendSummary:
    """Compute chronological cumulative volume trends from immutable Kettlebell logs."""
    kb_logs = [log for log in logs if is_kettlebell_workout_log(log)]
    chronological = sorted(
        kb_logs,
        key=lambda entry: (entry.local_date, entry.logged_at, entry.id),
    )

    cumulative_kg_raw = 0.0
    total_sets = 0
    total_reps = 0
    points: list[VolumeTrendPoint] = []

    for log in chronological:
        payload = log.payload_json
        session_kg = _as_float(payload.get("total_volume_kg"), log.quantity or 0.0)
        session_sets = _as_int(payload.get("total_sets"), 0)
        session_reps = _as_int(payload.get("total_reps"), 0)

        cumulative_kg_raw += session_kg
        total_sets += session_sets
        total_reps += session_reps

        raw_routine_id = payload.get("routine_id")
        routine_id = raw_routine_id if isinstance(raw_routine_id, str) else None
        routine_name = str(payload.get("routine_name", "Kettlebell Workout"))

        points.append(
            VolumeTrendPoint(
                session_id=log.id,
                local_date=log.local_date,
                routine_id=routine_id,
                routine_name=routine_name,
                session_volume=round_metric(from_kg(session_kg, display_unit)),
                cumulative_volume=round_metric(from_kg(cumulative_kg_raw, display_unit)),
                total_reps=session_reps,
                total_sets=session_sets,
            )
        )

    return VolumeTrendSummary(
        display_unit=display_unit,
        total_sessions=len(chronological),
        total_sets=total_sets,
        total_reps=total_reps,
        cumulative_volume=round_metric(from_kg(cumulative_kg_raw, display_unit)),
        cumulative_volume_kg=round_metric(cumulative_kg_raw),
        cumulative_volume_lb=round_metric(from_kg(cumulative_kg_raw, "lb")),
        trend_points=tuple(points),
    )
