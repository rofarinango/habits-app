from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.schemas.routine import WeightUnit
from app.services.achievements_catalog import (
    AchievementCategory,
    AchievementDomain,
    AchievementStatus,
    AchievementUnit,
)


class AchievementResponse(BaseModel):
    """Public API representation of a system-evaluated Achievement."""

    key: str
    title: str
    description: str
    category: AchievementCategory
    domain: AchievementDomain
    status: AchievementStatus
    current_value: float
    target_value: float
    unit: AchievementUnit
    percent_complete: float
    unlocked_at: datetime | None


class AchievementListResponse(BaseModel):
    """Server-computed Achievement catalog response with summary counts."""

    display_unit: WeightUnit
    total_count: int
    unlocked_count: int
    in_progress_count: int
    locked_count: int
    items: list[AchievementResponse]


class DashboardAchievementsSummary(BaseModel):
    """Compact Achievement progress summary surfaced on GET /api/v1/dashboard."""

    total_count: int
    unlocked_count: int
    recent_unlocks: list[AchievementResponse]
