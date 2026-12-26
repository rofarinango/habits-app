from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

HabitDomain = Literal["generic", "kettlebell", "reading"]
FrequencyType = Literal["daily", "weekly_days"]


def validate_weekdays(weekdays: list[int] | None) -> list[int] | None:
    """Validate ISO weekday numbers (1=Monday .. 7=Sunday) and return sorted unique values."""
    if weekdays is None:
        return None
    for day in weekdays:
        if day < 1 or day > 7:
            msg = "target_weekdays entries must be ISO weekdays between 1 (Mon) and 7 (Sun)."
            raise ValueError(msg)
    return sorted(set(weekdays))


class StreakSummaryResponse(BaseModel):
    """Server-derived Streak summary attached to Habit responses."""

    current_streak: int
    longest_streak: int
    completed_today: bool
    total_sessions: int
    last_completed_date: date | None


class HabitCreate(BaseModel):
    """Request payload for creating a new Habit."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    domain: HabitDomain = "generic"
    frequency_type: FrequencyType = "daily"
    target_weekdays: list[int] | None = None
    target_value: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=32)
    config_json: dict[str, Any] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "name must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("description", "unit")
    @classmethod
    def _strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("target_weekdays")
    @classmethod
    def _validate_target_weekdays(cls, value: list[int] | None) -> list[int] | None:
        return validate_weekdays(value)

    @model_validator(mode="after")
    def _validate_schedule(self) -> HabitCreate:
        if self.frequency_type == "weekly_days":
            if not self.target_weekdays:
                msg = (
                    "target_weekdays must contain at least one weekday when "
                    "frequency_type is 'weekly_days'."
                )
                raise ValueError(msg)
        elif self.target_weekdays is not None:
            msg = "target_weekdays must be omitted or null when frequency_type is 'daily'."
            raise ValueError(msg)
        return self


class HabitUpdate(BaseModel):
    """Partial update payload for modifying a Habit's configuration."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    domain: HabitDomain | None = None
    frequency_type: FrequencyType | None = None
    target_weekdays: list[int] | None = None
    target_value: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=32)
    config_json: dict[str, Any] | None = None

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

    @field_validator("description", "unit")
    @classmethod
    def _strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("target_weekdays")
    @classmethod
    def _validate_target_weekdays(cls, value: list[int] | None) -> list[int] | None:
        return validate_weekdays(value)


class HabitResponse(BaseModel):
    """Public API representation of a Habit with server-computed Streak metrics."""

    id: str
    name: str
    description: str | None
    domain: HabitDomain
    frequency_type: FrequencyType
    target_weekdays: list[int] | None
    target_value: float | None
    unit: str | None
    config_json: dict[str, Any]
    is_archived: bool
    created_at: datetime
    updated_at: datetime
    streak: StreakSummaryResponse


class HabitListResponse(BaseModel):
    """Paginated/collection response for GET /api/v1/habits."""

    items: list[HabitResponse]
    total: int
