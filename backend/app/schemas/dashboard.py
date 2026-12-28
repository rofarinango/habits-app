from __future__ import annotations

from datetime import date

from pydantic import BaseModel

from app.schemas.achievement import DashboardAchievementsSummary
from app.schemas.book import BookResponse
from app.schemas.habit import HabitResponse
from app.schemas.session_log import SessionLogResponse


class DashboardHabitItem(BaseModel):
    """Server-computed Plan/Trigger row for an active Habit on as_of_date."""

    habit: HabitResponse
    is_scheduled_today: bool
    completed_today: bool
    today_session_count: int
    today_quantity_total: float
    latest_session: SessionLogResponse | None


class DashboardSummary(BaseModel):
    """Aggregate Plan/Trigger progress counters for as_of_date."""

    total_active_habits: int
    scheduled_today_count: int
    completed_today_count: int
    today_workout_minutes: int = 0


class DashboardResponse(BaseModel):
    """Complete server-derived Today Dashboard payload for GET /api/v1/dashboard."""

    as_of_date: date
    summary: DashboardSummary
    today_habits: list[DashboardHabitItem]
    active_books: list[BookResponse]
    achievements_summary: DashboardAchievementsSummary
    recent_sessions: list[SessionLogResponse]
