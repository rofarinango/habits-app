from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from app.schemas.routine import WeightUnit
from app.services.kettlebell_catalog import (
    CuratedKettlebellExercise,
    get_catalog_exercise,
    get_default_weight,
)

MIN_DURATION_MINUTES = 5
MAX_DURATION_MINUTES = 60
DEFAULT_DURATION_MINUTES = 15
MAX_SETS_PER_EXERCISE = 10


@dataclass(frozen=True, slots=True)
class DailyFocusBlock:
    """Deterministic daily training focus definition rotating by calendar date."""

    slug: str
    title: str
    description: str
    exercise_keys: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class GeneratedDailyExercise:
    """Single prescribed exercise inside a deterministically generated daily workout."""

    position: int
    name: str
    animation_key: str
    movement_pattern: str
    target_sets: int
    target_reps: int
    target_weight: float
    weight_unit: WeightUnit
    estimated_minutes: float
    form_cues: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class GeneratedDailyWorkout:
    """Deterministic pre-made daily Kettlebell workout scaled to user-input minutes."""

    workout_key: str
    local_date: date
    duration_minutes: int
    estimated_duration_minutes: int
    focus_slug: str
    focus_title: str
    name: str
    description: str
    weight_unit: WeightUnit
    exercises: tuple[GeneratedDailyExercise, ...]


DAILY_FOCUS_BLOCKS: tuple[DailyFocusBlock, ...] = (
    DailyFocusBlock(
        slug="hinge_power",
        title="Hinge & Power",
        description="Posterior-chain power and crisp hip hinge conditioning.",
        exercise_keys=(
            "two_hand_swing",
            "kettlebell_deadlift",
            "kettlebell_clean",
            "kettlebell_row",
            "goblet_squat",
        ),
    ),
    DailyFocusBlock(
        slug="full_body_strength",
        title="Full-Body Strength",
        description="Balanced lower-body, upper-body push/pull, and hinge strength work.",
        exercise_keys=(
            "goblet_squat",
            "overhead_press",
            "kettlebell_row",
            "two_hand_swing",
            "turkish_get_up",
        ),
    ),
    DailyFocusBlock(
        slug="grind_press",
        title="Grind & Press",
        description="Controlled overhead stability, strict pressing, and pulling strength.",
        exercise_keys=(
            "turkish_get_up",
            "overhead_press",
            "kettlebell_deadlift",
            "kettlebell_row",
            "goblet_squat",
        ),
    ),
    DailyFocusBlock(
        slug="conditioning",
        title="Ballistic Conditioning",
        description="High-tempo ballistic kettlebell flows paired with steady recovery grinds.",
        exercise_keys=(
            "two_hand_swing",
            "kettlebell_snatch",
            "kettlebell_clean",
            "goblet_squat",
            "kettlebell_row",
        ),
    ),
)


def _select_exercise_count(duration_minutes: int) -> int:
    if duration_minutes < 10:
        return 2
    if duration_minutes < 20:
        return 3
    if duration_minutes < 35:
        return 4
    return 5


def _allocate_sets(
    exercises: tuple[CuratedKettlebellExercise, ...],
    duration_minutes: int,
) -> list[int]:
    """Deterministically distribute sets so estimated workout time tracks duration_minutes."""
    target_seconds = duration_minutes * 60
    sets = [1 for _ in exercises]
    total_seconds = sum(ex.seconds_per_set for ex in exercises)

    while True:
        best_idx: int | None = None
        best_error = abs(target_seconds - total_seconds)

        for idx, exercise in enumerate(exercises):
            if sets[idx] >= MAX_SETS_PER_EXERCISE:
                continue
            candidate_total = total_seconds + exercise.seconds_per_set
            candidate_error = abs(target_seconds - candidate_total)
            # Prefer adding sets while under target (or closer to target), balancing lowest sets.
            if (candidate_total <= target_seconds or candidate_error < best_error) and (
                best_idx is None or sets[idx] < sets[best_idx]
            ):
                best_idx = idx
                best_error = candidate_error

        if best_idx is None:
            break

        next_total = total_seconds + exercises[best_idx].seconds_per_set
        if next_total > target_seconds and abs(target_seconds - next_total) >= abs(
            target_seconds - total_seconds
        ):
            break

        sets[best_idx] += 1
        total_seconds = next_total

    return sets


def generate_daily_kettlebell_workout(
    *,
    duration_minutes: int,
    local_date: date,
    weight_unit: WeightUnit = "kg",
) -> GeneratedDailyWorkout:
    """Deterministically build a daily Kettlebell workout scaled to duration_minutes."""
    if duration_minutes < MIN_DURATION_MINUTES or duration_minutes > MAX_DURATION_MINUTES:
        msg = (
            f"duration_minutes must be between {MIN_DURATION_MINUTES} and "
            f"{MAX_DURATION_MINUTES}, got {duration_minutes}."
        )
        raise ValueError(msg)

    block_index = local_date.toordinal() % len(DAILY_FOCUS_BLOCKS)
    focus_block = DAILY_FOCUS_BLOCKS[block_index]

    exercise_count = _select_exercise_count(duration_minutes)
    selected_exercises: list[CuratedKettlebellExercise] = []
    for key in focus_block.exercise_keys[:exercise_count]:
        catalog_item = get_catalog_exercise(key)
        if catalog_item is None:  # pragma: no cover - guarded by catalog tests
            msg = f"Unknown catalog exercise key '{key}' in focus block '{focus_block.slug}'."
            raise RuntimeError(msg)
        selected_exercises.append(catalog_item)

    selected_tuple = tuple(selected_exercises)
    allocated_sets = _allocate_sets(selected_tuple, duration_minutes)

    generated_exercises: list[GeneratedDailyExercise] = []
    total_estimated_seconds = 0
    for position, (exercise, target_sets) in enumerate(
        zip(selected_tuple, allocated_sets, strict=True)
    ):
        ex_seconds = target_sets * exercise.seconds_per_set
        total_estimated_seconds += ex_seconds
        generated_exercises.append(
            GeneratedDailyExercise(
                position=position,
                name=exercise.name,
                animation_key=exercise.animation_key,
                movement_pattern=exercise.movement_pattern,
                target_sets=target_sets,
                target_reps=exercise.default_reps,
                target_weight=get_default_weight(exercise, weight_unit),
                weight_unit=weight_unit,
                estimated_minutes=round(ex_seconds / 60.0, 1),
                form_cues=exercise.form_cues,
            )
        )

    estimated_minutes = max(1, round(total_estimated_seconds / 60.0))
    workout_key = f"kb-daily-{local_date.isoformat()}-{duration_minutes}m"
    workout_name = f"Daily Kettlebell — {focus_block.title} ({duration_minutes} min)"

    return GeneratedDailyWorkout(
        workout_key=workout_key,
        local_date=local_date,
        duration_minutes=duration_minutes,
        estimated_duration_minutes=estimated_minutes,
        focus_slug=focus_block.slug,
        focus_title=focus_block.title,
        name=workout_name,
        description=focus_block.description,
        weight_unit=weight_unit,
        exercises=tuple(generated_exercises),
    )
