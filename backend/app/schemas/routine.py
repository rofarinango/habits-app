from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

WeightUnit = Literal["kg", "lb"]


class RoutineExerciseInput(BaseModel):
    """Target exercise definition inside a Kettlebell Routine create/update request."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    target_sets: int = Field(ge=1, le=50)
    target_reps: int = Field(ge=1, le=500)
    target_weight: float = Field(ge=0)
    weight_unit: WeightUnit = "kg"
    animation_key: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "Exercise name must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("animation_key", "notes")
    @classmethod
    def _strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RoutineExerciseResponse(BaseModel):
    """Public representation of an ordered exercise in a Kettlebell Routine."""

    id: str
    position: int
    name: str
    target_sets: int
    target_reps: int
    target_weight: float
    weight_unit: WeightUnit
    animation_key: str | None = None
    form_cues: list[str] = Field(default_factory=list)
    notes: str | None


class PreviousSetPerformanceResponse(BaseModel):
    """Single performed set from the most recent completed session for a Routine."""

    set_number: int
    reps: int
    weight: float
    weight_unit: WeightUnit


class PreviousExercisePerformanceResponse(BaseModel):
    """Previous performance snapshot for an exercise to guide progressive overload."""

    name: str
    routine_exercise_id: str | None
    sets: list[PreviousSetPerformanceResponse]
    total_reps: int
    total_volume_kg: float
    total_volume_lb: float


class PreviousWorkoutSummaryResponse(BaseModel):
    """Most recent completed workout summary attached to GET /api/v1/routines/{id}."""

    session_id: str
    local_date: date
    logged_at: datetime
    routine_name: str
    total_volume_kg: float
    total_volume_lb: float
    exercises: list[PreviousExercisePerformanceResponse]


class RoutineCreate(BaseModel):
    """Request payload for creating a reusable Kettlebell Routine."""

    model_config = ConfigDict(extra="forbid")

    habit_id: str = Field(min_length=1, max_length=36)
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    default_weight_unit: WeightUnit = "kg"
    exercises: list[RoutineExerciseInput] = Field(min_length=1, max_length=50)

    @field_validator("habit_id", "name")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "Field must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("description")
    @classmethod
    def _strip_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RoutineUpdate(BaseModel):
    """Partial update payload for modifying a Routine template and/or exercise list."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    default_weight_unit: WeightUnit | None = None
    exercises: list[RoutineExerciseInput] | None = Field(default=None, min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            msg = "name must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("description")
    @classmethod
    def _strip_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RoutineResponse(BaseModel):
    """Public representation of a Kettlebell Routine template."""

    id: str
    habit_id: str
    habit_name: str
    name: str
    description: str | None
    default_weight_unit: WeightUnit
    is_archived: bool
    total_completions: int
    last_completed_date: date | None
    created_at: datetime
    updated_at: datetime
    exercises: list[RoutineExerciseResponse]


class RoutineDetailResponse(RoutineResponse):
    """Detailed Routine response enriched with server-derived previous session performance."""

    previous_session: PreviousWorkoutSummaryResponse | None


class RoutineListResponse(BaseModel):
    """Collection response for GET /api/v1/routines."""

    items: list[RoutineResponse]
    total: int
