from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

from app.services.achievement_engine import (
    AchievementMetricsSnapshot,
    compute_achievement_metrics,
    evaluate_achievements,
)
from app.services.achievements_catalog import ACHIEVEMENT_CATALOG
from app.services.kettlebell import (
    PerformedExerciseInput,
    PerformedSetInput,
    build_kettlebell_payload,
    compute_workout_totals,
    from_kg,
    round_metric,
)
from app.services.reading import build_reading_payload


@dataclass
class _HabitStub:
    id: str
    frequency_type: str = "daily"
    target_weekdays: list[int] | None = None
    target_value: float | None = None


@dataclass
class _BookStub:
    id: str
    status: str = "completed"
    is_archived: bool = False
    total_pages: int | None = 300
    total_chapters: int | None = 10


@dataclass
class _LogStub:
    id: str
    habit_id: str
    local_date: date
    logged_at: datetime
    quantity: float | None
    unit: str | None
    payload_json: dict[str, Any]


def test_catalog_contains_14_unique_definitions_spanning_all_three_categories() -> None:
    assert len(ACHIEVEMENT_CATALOG) == 14
    keys = [d.key for d in ACHIEVEMENT_CATALOG]
    assert len(set(keys)) == 14
    assert {d.category for d in ACHIEVEMENT_CATALOG} == {"streak", "volume", "milestone"}


def test_evaluate_achievements_locked_in_progress_unlocked_and_permanent_unlocks() -> None:
    empty_metrics = AchievementMetricsSnapshot(
        total_sessions=0,
        best_streak_days=0,
        kettlebell_workouts_count=0,
        kettlebell_volume_kg=0.0,
        reading_pages_total=0,
        books_completed_count=0,
    )
    all_locked = evaluate_achievements(empty_metrics, {})
    assert all(item.status == "locked" and item.percent_complete == 0.0 for item in all_locked)
    assert all(item.newly_unlocked is False for item in all_locked)

    # Partial progress + newly earned unlocks
    now = datetime(2026, 12, 26, 12, 0, tzinfo=UTC)
    partial_metrics = AchievementMetricsSnapshot(
        total_sessions=3,
        best_streak_days=3,
        kettlebell_workouts_count=1,
        kettlebell_volume_kg=550.0,
        reading_pages_total=45,
        books_completed_count=1,
    )
    evaluated = {
        item.definition.key: item for item in evaluate_achievements(partial_metrics, {}, now=now)
    }

    assert evaluated["first_session"].status == "unlocked"
    assert evaluated["first_session"].newly_unlocked is True
    assert evaluated["first_session"].unlocked_at == now
    assert evaluated["first_kettlebell_workout"].status == "unlocked"
    assert evaluated["first_book_completed"].status == "unlocked"
    assert evaluated["streak_1d"].status == "unlocked"
    assert evaluated["kb_volume_500kg"].status == "unlocked"

    assert evaluated["ten_sessions"].status == "in_progress"
    assert evaluated["ten_sessions"].percent_complete == 30.0
    assert evaluated["reading_pages_100"].status == "in_progress"
    assert evaluated["reading_pages_100"].percent_complete == 45.0
    assert evaluated["streak_7d"].status == "in_progress"

    # Re-evaluating with persisted unlocks preserves original timestamp even if metrics drop
    original_ts = datetime(2026, 12, 20, 8, 0, tzinfo=UTC)
    re_eval = {
        item.definition.key: item
        for item in evaluate_achievements(
            empty_metrics,
            {"streak_7d": original_ts, "first_book_completed": original_ts},
            now=now,
        )
    }
    assert re_eval["streak_7d"].status == "unlocked"
    assert re_eval["streak_7d"].newly_unlocked is False
    assert re_eval["streak_7d"].unlocked_at == original_ts
    assert re_eval["streak_7d"].percent_complete == 100.0
    assert re_eval["first_book_completed"].status == "unlocked"


def test_evaluate_achievements_converts_kettlebell_volume_to_lb_server_side() -> None:
    metrics = AchievementMetricsSnapshot(
        total_sessions=1,
        best_streak_days=1,
        kettlebell_workouts_count=1,
        kettlebell_volume_kg=250.0,
        reading_pages_total=50,
        books_completed_count=0,
    )
    by_key = {
        item.definition.key: item for item in evaluate_achievements(metrics, {}, display_unit="lb")
    }
    kb_500 = by_key["kb_volume_500kg"]
    assert kb_500.unit == "lb"
    assert kb_500.current_value == round_metric(from_kg(250.0, "lb"))
    assert kb_500.target_value == round_metric(from_kg(500.0, "lb"))
    assert kb_500.percent_complete == 50.0
    # Non-kettlebell units remain unchanged
    assert by_key["reading_pages_100"].unit == "pages"


def test_compute_achievement_metrics_aggregates_across_habits_kettlebell_and_reading() -> None:
    kb_habit = _HabitStub(id="h-kb")
    read_habit = _HabitStub(id="h-read")
    totals = compute_workout_totals(
        [
            PerformedExerciseInput(
                name="Swings",
                sets=(PerformedSetInput(reps=25, weight=24.0, weight_unit="kg"),),
            )
        ]
    )  # 600 kg

    logs = [
        _LogStub(
            id="l1",
            habit_id="h-kb",
            local_date=date(2026, 12, 25),
            logged_at=datetime(2026, 12, 25, 10, 0, tzinfo=UTC),
            quantity=totals.total_volume_kg,
            unit="kg",
            payload_json=build_kettlebell_payload(
                routine_id="r1",
                routine_name="S&S",
                default_weight_unit="kg",
                totals=totals,
            ),
        ),
        _LogStub(
            id="l2",
            habit_id="h-read",
            local_date=date(2026, 12, 25),
            logged_at=datetime(2026, 12, 25, 21, 0, tzinfo=UTC),
            quantity=60.0,
            unit="pages",
            payload_json=build_reading_payload(
                book_id="b1",
                book_title="Deep Work",
                book_author="Cal Newport",
                unit="pages",
                amount=60,
                mark_completed=False,
            ),
        ),
        _LogStub(
            id="l3",
            habit_id="h-read",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 21, 0, tzinfo=UTC),
            quantity=50.0,
            unit="pages",
            payload_json=build_reading_payload(
                book_id="b1",
                book_title="Deep Work",
                book_author="Cal Newport",
                unit="pages",
                amount=50,
                mark_completed=True,
            ),
        ),
    ]
    books = [_BookStub(id="b1", status="completed", is_archived=True)]

    snapshot = compute_achievement_metrics(
        [kb_habit, read_habit],
        logs,
        books,
        as_of_date=date(2026, 12, 26),
    )
    assert snapshot.total_sessions == 3
    assert snapshot.best_streak_days == 2
    assert snapshot.kettlebell_workouts_count == 1
    assert snapshot.kettlebell_volume_kg == 600.0
    assert snapshot.reading_pages_total == 110
    assert snapshot.books_completed_count == 1
