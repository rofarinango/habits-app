from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any, Protocol

from app.services.achievements_catalog import (
    ACHIEVEMENT_CATALOG,
    AchievementDefinition,
    AchievementStatus,
    AchievementUnit,
)
from app.services.kettlebell import WeightUnit, compute_volume_trends, from_kg, round_metric
from app.services.reading import BookProgressLike, compute_reading_summary
from app.services.streak import HabitScheduleLike, compute_streak


class AchievementHabitLike(HabitScheduleLike, Protocol):
    """Minimal Habit interface for Achievement streak aggregation."""

    id: str


class AchievementSessionLogLike(Protocol):
    """Minimal SessionLog interface spanning generic, Kettlebell, and Reading metrics."""

    id: str
    habit_id: str
    local_date: date
    logged_at: datetime
    quantity: float | None
    unit: str | None
    payload_json: dict[str, Any]


@dataclass(frozen=True, slots=True)
class AchievementMetricsSnapshot:
    """Server-derived actor metrics snapshot evaluated against the Achievement catalog."""

    total_sessions: int
    best_streak_days: int
    kettlebell_workouts_count: int
    kettlebell_volume_kg: float
    reading_pages_total: int
    books_completed_count: int


@dataclass(frozen=True, slots=True)
class EvaluatedAchievement:
    """Single evaluated Achievement with live progress and permanent unlock state."""

    definition: AchievementDefinition
    status: AchievementStatus
    current_value: float
    target_value: float
    unit: AchievementUnit
    percent_complete: float
    unlocked_at: datetime | None
    newly_unlocked: bool


def compute_achievement_metrics(
    habits: Sequence[AchievementHabitLike],
    logs: Sequence[AchievementSessionLogLike],
    books: Sequence[BookProgressLike],
    *,
    as_of_date: date,
) -> AchievementMetricsSnapshot:
    """Derive deterministic cross-domain metrics from immutable Session/Log & Book records."""
    logs_by_habit: dict[str, list[AchievementSessionLogLike]] = {}
    for log in logs:
        logs_by_habit.setdefault(log.habit_id, []).append(log)

    best_streak_days = 0
    for habit in habits:
        habit_logs = logs_by_habit.get(habit.id, [])
        if not habit_logs:
            continue
        # Evaluate streak using max(as_of_date, latest log date) so historical streaks count.
        latest_date = max(entry.local_date for entry in habit_logs)
        eval_date = max(as_of_date, latest_date)
        streak = compute_streak(habit, habit_logs, as_of_date=eval_date)
        best_streak_days = max(best_streak_days, streak.longest_streak)

    kb_trends = compute_volume_trends(logs, display_unit="kg")
    reading_summary = compute_reading_summary(books, logs)
    books_completed_count = sum(1 for book in books if book.status == "completed")

    return AchievementMetricsSnapshot(
        total_sessions=len(logs),
        best_streak_days=best_streak_days,
        kettlebell_workouts_count=kb_trends.total_sessions,
        kettlebell_volume_kg=kb_trends.cumulative_volume_kg,
        reading_pages_total=reading_summary.total_pages_read,
        books_completed_count=books_completed_count,
    )


def _metric_value_for(
    definition: AchievementDefinition,
    metrics: AchievementMetricsSnapshot,
) -> float:
    kind = definition.metric_kind
    if kind == "total_sessions":
        return float(metrics.total_sessions)
    if kind == "best_streak_days":
        return float(metrics.best_streak_days)
    if kind == "kettlebell_workouts_count":
        return float(metrics.kettlebell_workouts_count)
    if kind == "kettlebell_volume_kg":
        return float(metrics.kettlebell_volume_kg)
    if kind == "reading_pages_total":
        return float(metrics.reading_pages_total)
    if kind == "books_completed_count":
        return float(metrics.books_completed_count)
    msg = f"Unsupported metric_kind: {kind!r}"
    raise ValueError(msg)


def evaluate_achievements(
    metrics: AchievementMetricsSnapshot,
    existing_unlocks: Mapping[str, datetime],
    *,
    display_unit: WeightUnit = "kg",
    now: datetime | None = None,
    catalog: Sequence[AchievementDefinition] = ACHIEVEMENT_CATALOG,
) -> tuple[EvaluatedAchievement, ...]:
    """Deterministically evaluate all canonical Achievements with permanent unlock semantics."""
    effective_now = now if now is not None else datetime.now(UTC)
    results: list[EvaluatedAchievement] = []

    for definition in catalog:
        raw_current = max(0.0, _metric_value_for(definition, metrics))
        raw_target = definition.threshold

        if definition.metric_kind == "kettlebell_volume_kg" and display_unit == "lb":
            display_current = round_metric(from_kg(raw_current, "lb"))
            display_target = round_metric(from_kg(raw_target, "lb"))
            effective_unit: AchievementUnit = "lb"
        else:
            display_current = round_metric(raw_current)
            display_target = round_metric(raw_target)
            effective_unit = definition.unit

        existing_ts = existing_unlocks.get(definition.key)
        if existing_ts is not None:
            normalized_ts = (
                existing_ts.replace(tzinfo=UTC) if existing_ts.tzinfo is None else existing_ts
            )
            results.append(
                EvaluatedAchievement(
                    definition=definition,
                    status="unlocked",
                    current_value=display_current,
                    target_value=display_target,
                    unit=effective_unit,
                    percent_complete=100.0,
                    unlocked_at=normalized_ts,
                    newly_unlocked=False,
                )
            )
            continue

        if raw_current >= raw_target:
            results.append(
                EvaluatedAchievement(
                    definition=definition,
                    status="unlocked",
                    current_value=display_current,
                    target_value=display_target,
                    unit=effective_unit,
                    percent_complete=100.0,
                    unlocked_at=effective_now,
                    newly_unlocked=True,
                )
            )
            continue

        pct = min(99.9, round((raw_current / raw_target) * 100.0, 1)) if raw_target > 0 else 0.0
        status: AchievementStatus = "in_progress" if raw_current > 0 else "locked"
        results.append(
            EvaluatedAchievement(
                definition=definition,
                status=status,
                current_value=display_current,
                target_value=display_target,
                unit=effective_unit,
                percent_complete=pct,
                unlocked_at=None,
                newly_unlocked=False,
            )
        )

    return tuple(results)
