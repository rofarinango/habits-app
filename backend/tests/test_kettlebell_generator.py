import re
from datetime import date, timedelta

import pytest

from app.services.kettlebell_catalog import (
    CURATED_KETTLEBELL_EXERCISES,
    get_form_cues,
    is_valid_animation_key,
    list_catalog_exercises,
    resolve_animation_key,
)
from app.services.kettlebell_generator import (
    DAILY_FOCUS_BLOCKS,
    MAX_DURATION_MINUTES,
    MIN_DURATION_MINUTES,
    generate_daily_kettlebell_workout,
)

EXPECTED_KEYS = {
    "two_hand_swing",
    "goblet_squat",
    "turkish_get_up",
    "kettlebell_clean",
    "overhead_press",
    "kettlebell_snatch",
    "kettlebell_row",
    "kettlebell_deadlift",
}

BANNED_COPY_PATTERNS = (
    r"\bxp\b",
    r"\bquest(s)?\b",
    r"\bcombo\b",
    r"\bbuff\b",
    r"\bboss\b",
    r"session/log",
    r"\bimmutable\b",
    r"!",
)


def test_curated_catalog_has_eight_canonical_exercises_with_clean_cues() -> None:
    catalog = list_catalog_exercises()
    assert len(catalog) == 8
    keys = {ex.animation_key for ex in catalog}
    assert keys == EXPECTED_KEYS

    for exercise in catalog:
        assert is_valid_animation_key(exercise.animation_key)
        assert exercise.default_reps >= 1
        assert exercise.default_weight_kg > 0
        assert exercise.default_weight_lb > 0
        assert exercise.seconds_per_set > 0
        assert 2 <= len(exercise.form_cues) <= 3
        for cue in exercise.form_cues:
            assert cue.strip() == cue
            lower_cue = cue.lower()
            for pattern in BANNED_COPY_PATTERNS:
                assert re.search(pattern, lower_cue) is None


def test_resolve_animation_key_handles_explicit_aliases_and_unknown_names() -> None:
    # Valid explicit key takes precedence even over an unrelated name
    assert resolve_animation_key("Custom Pull", explicit_key="kettlebell_row") == "kettlebell_row"
    # Invalid explicit key does not silently pass through
    assert resolve_animation_key("Two-Hand Swing", explicit_key="not_a_key") is None

    # Exact & alias matching with varied case, punctuation, and whitespace
    assert resolve_animation_key("  Two-Hand Kettlebell Swing ") == "two_hand_swing"
    assert resolve_animation_key("KB Swings") == "two_hand_swing"
    assert resolve_animation_key("Turkish Get-Up") == "turkish_get_up"
    assert resolve_animation_key("TGU") == "turkish_get_up"
    assert resolve_animation_key("Heavy Goblet Squat") == "goblet_squat"
    assert resolve_animation_key("One-Arm Kettlebell Clean") == "kettlebell_clean"
    assert resolve_animation_key("Strict Military Press") == "overhead_press"
    assert resolve_animation_key("Single Arm KB Snatch") == "kettlebell_snatch"
    assert resolve_animation_key("Bent-Over Kettlebell Row") == "kettlebell_row"
    assert resolve_animation_key("Romanian Deadlift") == "kettlebell_deadlift"

    # Unmatched exercises return None gracefully
    assert resolve_animation_key("Farmer Carry") is None
    assert resolve_animation_key("   ") is None

    assert len(get_form_cues("two_hand_swing")) == 3
    assert get_form_cues(None) == ()
    assert get_form_cues("unknown_key") == ()


def test_daily_generator_is_deterministic_for_identical_inputs() -> None:
    target_date = date(2026, 12, 27)
    first = generate_daily_kettlebell_workout(
        duration_minutes=20,
        local_date=target_date,
        weight_unit="kg",
    )
    second = generate_daily_kettlebell_workout(
        duration_minutes=20,
        local_date=target_date,
        weight_unit="kg",
    )

    assert first == second
    assert first.workout_key == "kb-daily-2026-12-27-20m"
    assert first.duration_minutes == 20
    assert first.weight_unit == "kg"
    assert len(first.exercises) == 4


def test_daily_generator_rotates_focus_blocks_across_consecutive_dates() -> None:
    start = date(2026, 12, 27)
    seen_slugs = [
        generate_daily_kettlebell_workout(
            duration_minutes=15,
            local_date=start + timedelta(days=offset),
        ).focus_slug
        for offset in range(len(DAILY_FOCUS_BLOCKS))
    ]
    assert len(set(seen_slugs)) == len(DAILY_FOCUS_BLOCKS)

    # Full cycle repeats deterministically on day + len(DAILY_FOCUS_BLOCKS)
    cycled = generate_daily_kettlebell_workout(
        duration_minutes=15,
        local_date=start + timedelta(days=len(DAILY_FOCUS_BLOCKS)),
    )
    assert cycled.focus_slug == seen_slugs[0]


@pytest.mark.parametrize(
    ("duration_minutes", "expected_exercise_count"),
    [
        (5, 2),
        (10, 3),
        (15, 3),
        (20, 4),
        (30, 4),
        (45, 5),
        (60, 5),
    ],
)
def test_daily_generator_scales_exercises_and_sets_across_valid_durations(
    duration_minutes: int,
    expected_exercise_count: int,
) -> None:
    workout = generate_daily_kettlebell_workout(
        duration_minutes=duration_minutes,
        local_date=date(2026, 12, 27),
        weight_unit="kg",
    )
    assert len(workout.exercises) == expected_exercise_count
    assert abs(workout.estimated_duration_minutes - duration_minutes) <= 2

    for idx, exercise in enumerate(workout.exercises):
        assert exercise.position == idx
        assert is_valid_animation_key(exercise.animation_key)
        assert exercise.target_sets >= 1
        assert exercise.target_reps >= 1
        assert exercise.target_weight > 0
        assert exercise.weight_unit == "kg"
        assert len(exercise.form_cues) >= 2


def test_daily_generator_supports_lb_weight_unit() -> None:
    kg_workout = generate_daily_kettlebell_workout(
        duration_minutes=15,
        local_date=date(2026, 12, 27),
        weight_unit="kg",
    )
    lb_workout = generate_daily_kettlebell_workout(
        duration_minutes=15,
        local_date=date(2026, 12, 27),
        weight_unit="lb",
    )

    assert lb_workout.weight_unit == "lb"
    assert [ex.animation_key for ex in lb_workout.exercises] == [
        ex.animation_key for ex in kg_workout.exercises
    ]
    for kg_ex, lb_ex in zip(kg_workout.exercises, lb_workout.exercises, strict=True):
        assert lb_ex.weight_unit == "lb"
        assert lb_ex.target_weight > kg_ex.target_weight


@pytest.mark.parametrize("bad_duration", [-5, 0, 4, 61, 120])
def test_daily_generator_rejects_out_of_range_durations(bad_duration: int) -> None:
    with pytest.raises(ValueError, match=f"{MIN_DURATION_MINUTES}.*{MAX_DURATION_MINUTES}"):
        generate_daily_kettlebell_workout(
            duration_minutes=bad_duration,
            local_date=date(2026, 12, 27),
        )


def test_all_focus_blocks_reference_valid_catalog_keys() -> None:
    valid_keys = {ex.animation_key for ex in CURATED_KETTLEBELL_EXERCISES}
    for block in DAILY_FOCUS_BLOCKS:
        assert len(block.exercise_keys) == 5
        assert set(block.exercise_keys) <= valid_keys
        assert len(set(block.exercise_keys)) == 5
