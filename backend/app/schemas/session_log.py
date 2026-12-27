from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.achievement import AchievementResponse
from app.schemas.habit import HabitDomain, StreakSummaryResponse


class SessionLogCreate(BaseModel):
    """Append-only request payload for recording a new immutable Session/Log."""

    model_config = ConfigDict(extra="forbid")

    local_date: date | None = None
    quantity: float | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, max_length=32)
    notes: str | None = Field(default=None, max_length=2000)
    payload_json: dict[str, Any] = Field(default_factory=dict)

    @field_validator("unit", "notes")
    @classmethod
    def _strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class SessionLogResponse(BaseModel):
    """Public API representation of an immutable Session/Log record."""

    id: str
    habit_id: str
    habit_name: str
    habit_domain: HabitDomain
    habit_is_archived: bool
    logged_at: datetime
    local_date: date
    quantity: float | None
    unit: str | None
    notes: str | None
    payload_json: dict[str, Any]


class SessionLogCreatedResponse(BaseModel):
    """Response returned upon appending a Session/Log, including updated Streak."""

    session: SessionLogResponse
    streak: StreakSummaryResponse
    newly_unlocked_achievements: list[AchievementResponse] = Field(default_factory=list)


class SessionLogListResponse(BaseModel):
    """Reverse-chronological collection of immutable Session/Log entries."""

    items: list[SessionLogResponse]
    total: int
