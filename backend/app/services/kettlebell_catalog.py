from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from app.schemas.routine import WeightUnit

MovementPattern = Literal["hinge", "squat", "carry_getup", "ballistic", "press", "pull"]


@dataclass(frozen=True, slots=True)
class CuratedKettlebellExercise:
    """Canonical curated Kettlebell exercise definition owned by the backend."""

    animation_key: str
    name: str
    movement_pattern: MovementPattern
    default_reps: int
    default_weight_kg: float
    default_weight_lb: float
    seconds_per_set: int
    form_cues: tuple[str, ...]
    match_aliases: tuple[str, ...]


CURATED_KETTLEBELL_EXERCISES: tuple[CuratedKettlebellExercise, ...] = (
    CuratedKettlebellExercise(
        animation_key="two_hand_swing",
        name="Two-Hand Kettlebell Swing",
        movement_pattern="hinge",
        default_reps=15,
        default_weight_kg=16.0,
        default_weight_lb=35.0,
        seconds_per_set=75,
        form_cues=(
            "Hinge cleanly at the hips while keeping your spine neutral.",
            "Snap hips forward to float the bell to chest height.",
            "Keep shoulders packed and let arms act as straight ropes.",
        ),
        match_aliases=(
            "two hand kettlebell swing",
            "two hand swing",
            "kettlebell swing",
            "kb swing",
            "russian swing",
            "russian kettlebell swing",
            "hardstyle swing",
            "one arm swing",
            "single arm swing",
            "swing",
            "swings",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="goblet_squat",
        name="Goblet Squat",
        movement_pattern="squat",
        default_reps=10,
        default_weight_kg=16.0,
        default_weight_lb=35.0,
        seconds_per_set=75,
        form_cues=(
            "Hold the bell tight by the horns at chest height.",
            "Sit between your heels while knees track over your toes.",
            "Drive through mid-foot to stand tall with a braced core.",
        ),
        match_aliases=(
            "goblet squat",
            "kettlebell goblet squat",
            "kb goblet squat",
            "kettlebell squat",
            "front squat",
            "squat",
            "squats",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="turkish_get_up",
        name="Turkish Get-Up",
        movement_pattern="carry_getup",
        default_reps=2,
        default_weight_kg=12.0,
        default_weight_lb=25.0,
        seconds_per_set=120,
        form_cues=(
            "Keep the working arm locked vertically overhead on every step.",
            "Track the bell with your eyes until you reach standing.",
            "Reverse each transition to the floor under slow control.",
        ),
        match_aliases=(
            "turkish get up",
            "turkish getup",
            "tgu",
            "get up",
            "getup",
            "kettlebell get up",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="kettlebell_clean",
        name="Kettlebell Clean",
        movement_pattern="ballistic",
        default_reps=8,
        default_weight_kg=16.0,
        default_weight_lb=35.0,
        seconds_per_set=75,
        form_cues=(
            "Zip the bell close to your torso using crisp hip drive.",
            "Rotate your hand smoothly around the handle into the rack.",
            "Finish with a vertical forearm and elbow tucked to your ribs.",
        ),
        match_aliases=(
            "kettlebell clean",
            "kb clean",
            "single arm clean",
            "one arm clean",
            "clean",
            "cleans",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="overhead_press",
        name="Kettlebell Overhead Press",
        movement_pattern="press",
        default_reps=6,
        default_weight_kg=12.0,
        default_weight_lb=25.0,
        seconds_per_set=80,
        form_cues=(
            "Start in a tight rack position with glutes and abs braced.",
            "Press straight overhead until your bicep aligns beside your ear.",
            "Pull the bell back down into the rack with steady control.",
        ),
        match_aliases=(
            "kettlebell overhead press",
            "overhead press",
            "military press",
            "kettlebell press",
            "kb press",
            "strict press",
            "shoulder press",
            "clean and press",
            "press",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="kettlebell_snatch",
        name="Kettlebell Snatch",
        movement_pattern="ballistic",
        default_reps=10,
        default_weight_kg=16.0,
        default_weight_lb=35.0,
        seconds_per_set=75,
        form_cues=(
            "Drive the bell forcefully upward from an explosive hip hinge.",
            "Punch your hand smoothly through the handle near the top.",
            "Lock out overhead with wrist straight and shoulder packed.",
        ),
        match_aliases=(
            "kettlebell snatch",
            "kb snatch",
            "single arm snatch",
            "one arm snatch",
            "snatch",
            "snatches",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="kettlebell_row",
        name="Kettlebell Row",
        movement_pattern="pull",
        default_reps=10,
        default_weight_kg=16.0,
        default_weight_lb=35.0,
        seconds_per_set=70,
        form_cues=(
            "Brace in a hinged stance with a flat, steady back.",
            "Pull the bell toward your hip while keeping shoulder away from ear.",
            "Pause briefly at the top and lower under full control.",
        ),
        match_aliases=(
            "kettlebell row",
            "kb row",
            "bent over row",
            "single arm row",
            "one arm row",
            "gorilla row",
            "renegade row",
            "row",
            "rows",
        ),
    ),
    CuratedKettlebellExercise(
        animation_key="kettlebell_deadlift",
        name="Kettlebell Deadlift",
        movement_pattern="hinge",
        default_reps=10,
        default_weight_kg=20.0,
        default_weight_lb=45.0,
        seconds_per_set=70,
        form_cues=(
            "Center the bell between your arches with shins nearly vertical.",
            "Push hips back, pack your lats tight, and grip firmly.",
            "Stand tall by pushing the floor away and locking hips smoothly.",
        ),
        match_aliases=(
            "kettlebell deadlift",
            "kb deadlift",
            "sumo deadlift",
            "romanian deadlift",
            "single leg deadlift",
            "rdl",
            "deadlift",
            "deadlifts",
        ),
    ),
)

_CATALOG_BY_KEY: dict[str, CuratedKettlebellExercise] = {
    exercise.animation_key: exercise for exercise in CURATED_KETTLEBELL_EXERCISES
}

_NORMALIZE_RE = re.compile(r"[^a-z0-9]+")


def _normalize_name(raw: str) -> str:
    return _NORMALIZE_RE.sub(" ", raw.strip().lower()).strip()


_EXACT_ALIAS_TO_KEY: dict[str, str] = {}
_SUBSTRING_ALIASES: list[tuple[str, str]] = []
for _exercise in CURATED_KETTLEBELL_EXERCISES:
    _all_aliases = {_normalize_name(_exercise.name)} | {
        _normalize_name(alias) for alias in _exercise.match_aliases
    }
    for _alias in _all_aliases:
        _EXACT_ALIAS_TO_KEY[_alias] = _exercise.animation_key
        _SUBSTRING_ALIASES.append((_alias, _exercise.animation_key))

# Prefer longer, more specific phrases before shorter words (e.g., "goblet squat" before "squat").
_SUBSTRING_ALIASES.sort(key=lambda pair: (-len(pair[0]), pair[0]))


def list_catalog_exercises() -> tuple[CuratedKettlebellExercise, ...]:
    """Return the immutable ordered catalog of curated Kettlebell exercises."""
    return CURATED_KETTLEBELL_EXERCISES


def is_valid_animation_key(animation_key: str) -> bool:
    """Return True if animation_key belongs to the canonical Kettlebell catalog."""
    return animation_key in _CATALOG_BY_KEY


def get_catalog_exercise(animation_key: str) -> CuratedKettlebellExercise | None:
    """Look up a curated Kettlebell exercise by canonical animation_key."""
    return _CATALOG_BY_KEY.get(animation_key)


def get_default_weight(exercise: CuratedKettlebellExercise, weight_unit: WeightUnit) -> float:
    """Return the curated starting weight for an exercise in kg or lb."""
    if weight_unit == "lb":
        return exercise.default_weight_lb
    return exercise.default_weight_kg


def get_form_cues(animation_key: str | None) -> tuple[str, ...]:
    """Return form cues for a canonical animation_key, or empty tuple if None/unknown."""
    if animation_key is None:
        return ()
    exercise = _CATALOG_BY_KEY.get(animation_key)
    return exercise.form_cues if exercise is not None else ()


def resolve_animation_key(name: str, explicit_key: str | None = None) -> str | None:
    """Resolve an exercise animation_key via explicit value or deterministic matching."""
    if explicit_key is not None:
        cleaned_key = explicit_key.strip()
        if cleaned_key in _CATALOG_BY_KEY:
            return cleaned_key
        return None

    normalized = _normalize_name(name)
    if not normalized:
        return None

    exact = _EXACT_ALIAS_TO_KEY.get(normalized)
    if exact is not None:
        return exact

    padded = f" {normalized} "
    for alias, key in _SUBSTRING_ALIASES:
        if f" {alias} " in padded:
            return key

    return None
