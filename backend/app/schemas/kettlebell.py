from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.achievement import AchievementResponse
from app.schemas.habit import StreakSummaryResponse
from app.schemas.routine import WeightUnit
from app.schemas.session_log import SessionLogResponse

WorkoutSource = Literal["routine", "daily_generated"]


class KettlebellExerciseCatalogItem(BaseModel):
    """Curated Kettlebell exercise metadata including canonical animation_key and cues."""

    animation_key: str
    name: str
    movement_pattern: str
    default_reps: int
    default_weight_kg: float
    default_weight_lb: float
    form_cues: list[str]


class KettlebellExerciseCatalogResponse(BaseModel):
    """Collection response for GET /api/v1/kettlebell/exercises."""

    items: list[KettlebellExerciseCatalogItem]
    total: int


class GeneratedDailyWorkoutExercise(BaseModel):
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
    form_cues: list[str]


class GeneratedDailyWorkoutResponse(BaseModel):
    """Deterministic daily Kettlebell workout generated from user-input duration in minutes."""

    workout_key: str
    local_date: date
    duration_minutes: int
    estimated_duration_minutes: int
    focus_slug: str
    focus_title: str
    name: str
    description: str
    weight_unit: WeightUnit
    exercises: list[GeneratedDailyWorkoutExercise]


class WorkoutSetCreate(BaseModel):
    """Single performed set logged during a guided Kettlebell workout."""

    model_config = ConfigDict(extra="forbid")

    reps: int = Field(ge=1, le=500)
    weight: float = Field(ge=0)
    weight_unit: WeightUnit = "kg"


class WorkoutExerciseCreate(BaseModel):
    """Performed exercise with one or more completed sets."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    routine_exercise_id: str | None = Field(default=None, max_length=36)
    notes: str | None = Field(default=None, max_length=500)
    sets: list[WorkoutSetCreate] = Field(min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "Exercise name must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("routine_exercise_id", "notes")
    @classmethod
    def _strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RoutineSessionCreate(BaseModel):
    """Append-only request payload for completing a guided Kettlebell Routine workout."""

    model_config = ConfigDict(extra="forbid")

    local_date: date | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=240)
    notes: str | None = Field(default=None, max_length=2000)
    exercises: list[WorkoutExerciseCreate] = Field(min_length=1, max_length=50)

    @field_validator("notes")
    @classmethod
    def _strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DailyWorkoutSessionCreate(BaseModel):
    """Append-only request payload for completing a generated daily Kettlebell workout."""

    model_config = ConfigDict(extra="forbid")

    habit_id: str = Field(min_length=1, max_length=36)
    duration_minutes: int = Field(ge=1, le=240)
    workout_name: str = Field(min_length=1, max_length=160)
    workout_key: str | None = Field(default=None, max_length=80)
    weight_unit: WeightUnit = "kg"
    local_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)
    exercises: list[WorkoutExerciseCreate] = Field(min_length=1, max_length=50)

    @field_validator("habit_id", "workout_name")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "Field must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("workout_key", "notes")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class WorkoutSetResponse(BaseModel):
    """Normalized performed set metrics in kg and lb."""

    set_number: int
    reps: int
    weight: float
    weight_unit: WeightUnit
    volume_kg: float
    volume_lb: float


class WorkoutExerciseResponse(BaseModel):
    """Normalized performed exercise summary."""

    name: str
    routine_exercise_id: str | None
    notes: str | None
    sets: list[WorkoutSetResponse]
    total_sets: int
    total_reps: int
    total_volume_kg: float
    total_volume_lb: float


class KettlebellWorkoutSummaryResponse(BaseModel):
    """Structured summary of a completed immutable Kettlebell workout session."""

    session_id: str
    habit_id: str
    habit_name: str
    routine_id: str | None
    routine_name: str
    source: WorkoutSource = "routine"
    duration_minutes: int | None = None
    local_date: date
    logged_at: datetime
    notes: str | None
    total_sets: int
    total_reps: int
    total_volume_kg: float
    total_volume_lb: float
    display_unit: WeightUnit
    display_volume: float
    exercises: list[WorkoutExerciseResponse]


class RoutineSessionCreatedResponse(BaseModel):
    """Response returned after persisting an immutable Kettlebell workout Session/Log."""

    session: SessionLogResponse
    workout: KettlebellWorkoutSummaryResponse
    streak: StreakSummaryResponse
    newly_unlocked_achievements: list[AchievementResponse] = Field(default_factory=list)


class VolumeTrendPointResponse(BaseModel):
    """Chronological workout data point with session and running cumulative volume."""

    session_id: str
    local_date: date
    routine_id: str | None
    routine_name: str
    session_volume: float
    cumulative_volume: float
    total_reps: int
    total_sets: int


class KettlebellHistoryResponse(BaseModel):
    """Server-computed Kettlebell workout history and cumulative volume trends."""

    display_unit: WeightUnit
    total_sessions: int
    total_sets: int
    total_reps: int
    cumulative_volume: float
    cumulative_volume_kg: float
    cumulative_volume_lb: float
    trend_points: list[VolumeTrendPointResponse]
    items: list[KettlebellWorkoutSummaryResponse]
