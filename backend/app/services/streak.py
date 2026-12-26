from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Protocol

_FLOAT_TOLERANCE = 1e-9


class HabitScheduleLike(Protocol):
    """Minimal structural interface required to compute habit schedules and streaks."""

    frequency_type: str
    target_weekdays: list[int] | None
    target_value: float | None


class SessionLogLike(Protocol):
    """Minimal structural interface for an immutable Session/Log record."""

    local_date: date
    quantity: float | None


@dataclass(frozen=True, slots=True)
class DailyTotals:
    """Aggregated Session/Log totals for a single local calendar date."""

    session_count: int
    quantity_total: float


@dataclass(frozen=True, slots=True)
class StreakSummary:
    """Server-derived Streak metrics computed deterministically from Session/Log records."""

    current_streak: int
    longest_streak: int
    completed_today: bool
    total_sessions: int
    last_completed_date: date | None


def is_habit_scheduled_on(habit: HabitScheduleLike, target_date: date) -> bool:
    """Return True when the habit is scheduled to be performed on target_date."""
    if habit.frequency_type == "daily":
        return True
    if habit.frequency_type == "weekly_days":
        weekdays = habit.target_weekdays or []
        return target_date.isoweekday() in weekdays
    msg = f"Unsupported frequency_type: {habit.frequency_type!r}"
    raise ValueError(msg)


def compute_daily_totals(logs: Sequence[SessionLogLike]) -> dict[date, DailyTotals]:
    """Aggregate session counts and numeric quantities by local_date."""
    counts: dict[date, int] = {}
    quantities: dict[date, float] = {}

    for log in logs:
        day = log.local_date
        counts[day] = counts.get(day, 0) + 1
        quantities[day] = quantities.get(day, 0.0) + (
            log.quantity if log.quantity is not None else 0.0
        )

    return {
        day: DailyTotals(session_count=counts[day], quantity_total=quantities[day])
        for day in counts
    }


def is_date_qualified(
    habit: HabitScheduleLike,
    daily_totals: dict[date, DailyTotals],
    target_date: date,
) -> bool:
    """Return True if target_date satisfied the habit's completion criteria."""
    totals = daily_totals.get(target_date)
    if totals is None or totals.session_count <= 0:
        return False
    if habit.target_value is None:
        return True
    return totals.quantity_total + _FLOAT_TOLERANCE >= habit.target_value


def compute_streak(
    habit: HabitScheduleLike,
    logs: Sequence[SessionLogLike],
    as_of_date: date,
) -> StreakSummary:
    """Deterministically derive Streak metrics as of as_of_date from immutable logs.

    Logs dated strictly after as_of_date are excluded so historical evaluations
    remain reproducible and timezone-safe.
    """
    eligible_logs = [log for log in logs if log.local_date <= as_of_date]
    total_sessions = len(eligible_logs)
    if total_sessions == 0:
        return StreakSummary(
            current_streak=0,
            longest_streak=0,
            completed_today=False,
            total_sessions=0,
            last_completed_date=None,
        )

    daily_totals = compute_daily_totals(eligible_logs)
    qualifying_dates = sorted(
        day for day in daily_totals if is_date_qualified(habit, daily_totals, day)
    )
    if not qualifying_dates:
        return StreakSummary(
            current_streak=0,
            longest_streak=0,
            completed_today=False,
            total_sessions=total_sessions,
            last_completed_date=None,
        )

    qualifying_set = set(qualifying_dates)
    completed_today = as_of_date in qualifying_set
    last_completed_date = qualifying_dates[-1]

    if habit.frequency_type == "weekly_days" and not habit.target_weekdays:
        return StreakSummary(
            current_streak=0,
            longest_streak=0,
            completed_today=completed_today,
            total_sessions=total_sessions,
            last_completed_date=last_completed_date,
        )

    current_run = 0
    longest_run = 0
    cursor = qualifying_dates[0]
    one_day = timedelta(days=1)

    while cursor <= as_of_date:
        if is_habit_scheduled_on(habit, cursor):
            if cursor in qualifying_set:
                current_run += 1
                if current_run > longest_run:
                    longest_run = current_run
            elif cursor < as_of_date:
                current_run = 0
        cursor += one_day

    return StreakSummary(
        current_streak=current_run,
        longest_streak=longest_run,
        completed_today=completed_today,
        total_sessions=total_sessions,
        last_completed_date=last_completed_date,
    )
