from dataclasses import dataclass
from datetime import date

import pytest

from app.models import Habit, SessionLog
from app.services.streak import (
    StreakSummary,
    compute_daily_totals,
    compute_streak,
    is_habit_scheduled_on,
)


@dataclass
class _HabitStub:
    frequency_type: str = "daily"
    target_weekdays: list[int] | None = None
    target_value: float | None = None


@dataclass
class _LogStub:
    local_date: date
    quantity: float | None = None


def test_empty_history_returns_zeroed_streak() -> None:
    habit = _HabitStub(frequency_type="daily")
    result = compute_streak(habit, [], as_of_date=date(2026, 12, 26))

    assert result == StreakSummary(
        current_streak=0,
        longest_streak=0,
        completed_today=False,
        total_sessions=0,
        last_completed_date=None,
    )


def test_daily_consecutive_streak_and_same_day_coalescing() -> None:
    habit = _HabitStub(frequency_type="daily")
    logs = [
        _LogStub(local_date=date(2026, 12, 24)),
        _LogStub(local_date=date(2026, 12, 25)),
        _LogStub(local_date=date(2026, 12, 25)),
        _LogStub(local_date=date(2026, 12, 26)),
        _LogStub(local_date=date(2026, 12, 26)),
    ]

    result = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))

    assert result == StreakSummary(
        current_streak=3,
        longest_streak=3,
        completed_today=True,
        total_sessions=5,
        last_completed_date=date(2026, 12, 26),
    )


def test_daily_streak_stays_alive_today_until_day_missed_and_preserves_longest() -> None:
    habit = _HabitStub(frequency_type="daily")
    logs = [
        _LogStub(local_date=date(2026, 12, 10)),
        _LogStub(local_date=date(2026, 12, 11)),
        _LogStub(local_date=date(2026, 12, 12)),
        _LogStub(local_date=date(2026, 12, 13)),
        _LogStub(local_date=date(2026, 12, 24)),
        _LogStub(local_date=date(2026, 12, 25)),
    ]

    # Alive before end of 2026-12-26 because 2026-12-25 qualified
    alive = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))
    assert alive == StreakSummary(
        current_streak=2,
        longest_streak=4,
        completed_today=False,
        total_sessions=6,
        last_completed_date=date(2026, 12, 25),
    )

    # Missed 2026-12-26 -> streak resets on 2026-12-27 while preserving longest_streak=4
    broken = compute_streak(habit, logs, as_of_date=date(2026, 12, 27))
    assert broken == StreakSummary(
        current_streak=0,
        longest_streak=4,
        completed_today=False,
        total_sessions=6,
        last_completed_date=date(2026, 12, 25),
    )


def test_target_value_requires_daily_quantity_sum_to_meet_threshold() -> None:
    habit = _HabitStub(frequency_type="daily", target_value=20.0)
    logs = [
        # Dec 24: 15 pages -> below target (does not qualify)
        _LogStub(local_date=date(2026, 12, 24), quantity=15.0),
        # Dec 25: 10 + 10 pages -> meets target (qualifies)
        _LogStub(local_date=date(2026, 12, 25), quantity=10.0),
        _LogStub(local_date=date(2026, 12, 25), quantity=10.0),
        # Dec 26: 7.5 + 12.5 pages -> meets target (qualifies)
        _LogStub(local_date=date(2026, 12, 26), quantity=7.5),
        _LogStub(local_date=date(2026, 12, 26), quantity=12.5),
    ]

    totals = compute_daily_totals(logs)
    assert totals[date(2026, 12, 24)].quantity_total == 15.0
    assert totals[date(2026, 12, 25)].session_count == 2
    assert totals[date(2026, 12, 25)].quantity_total == 20.0

    result = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))
    assert result == StreakSummary(
        current_streak=2,
        longest_streak=2,
        completed_today=True,
        total_sessions=5,
        last_completed_date=date(2026, 12, 26),
    )


def test_target_value_handles_floating_point_summation_precision() -> None:
    habit = _HabitStub(frequency_type="daily", target_value=0.3)
    logs = [
        _LogStub(local_date=date(2026, 12, 26), quantity=0.1),
        _LogStub(local_date=date(2026, 12, 26), quantity=0.2),
    ]

    result = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))
    assert result.completed_today is True
    assert result.current_streak == 1


def test_weekly_days_schedule_skips_rest_days_and_breaks_on_missed_scheduled_day() -> None:
    # Mon (1), Wed (3), Fri (5)
    # 2026-12-21 = Mon, 22 = Tue, 23 = Wed, 24 = Thu, 25 = Fri, 26 = Sat, 28 = Mon
    habit = _HabitStub(frequency_type="weekly_days", target_weekdays=[1, 3, 5])
    assert is_habit_scheduled_on(habit, date(2026, 12, 21)) is True
    assert is_habit_scheduled_on(habit, date(2026, 12, 22)) is False

    logs = [
        _LogStub(local_date=date(2026, 12, 21)),  # Mon
        _LogStub(local_date=date(2026, 12, 23)),  # Wed
        _LogStub(local_date=date(2026, 12, 25)),  # Fri
    ]

    # On Saturday (rest day), streak stays at 3
    saturday = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))
    assert saturday == StreakSummary(
        current_streak=3,
        longest_streak=3,
        completed_today=False,
        total_sessions=3,
        last_completed_date=date(2026, 12, 25),
    )

    # On next Monday before logging, streak is still alive at 3
    monday_before_log = compute_streak(habit, logs, as_of_date=date(2026, 12, 28))
    assert monday_before_log == StreakSummary(
        current_streak=3,
        longest_streak=3,
        completed_today=False,
        total_sessions=3,
        last_completed_date=date(2026, 12, 25),
    )

    # On Tuesday after missing Monday (scheduled), streak breaks to 0 while longest remains 3
    tuesday_after_miss = compute_streak(habit, logs, as_of_date=date(2026, 12, 29))
    assert tuesday_after_miss == StreakSummary(
        current_streak=0,
        longest_streak=3,
        completed_today=False,
        total_sessions=3,
        last_completed_date=date(2026, 12, 25),
    )


def test_out_of_order_and_future_logs_handled_deterministically() -> None:
    habit = _HabitStub(frequency_type="daily")
    logs = [
        _LogStub(local_date=date(2026, 12, 28)),  # Future relative to Dec 26
        _LogStub(local_date=date(2026, 12, 26)),
        _LogStub(local_date=date(2026, 12, 24)),
        _LogStub(local_date=date(2026, 12, 25)),
    ]

    result = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))
    assert result == StreakSummary(
        current_streak=3,
        longest_streak=3,
        completed_today=True,
        total_sessions=3,
        last_completed_date=date(2026, 12, 26),
    )


def test_domain_extensibility_with_orm_models_across_domains() -> None:
    for domain in ("generic", "kettlebell", "reading", "meditation"):
        habit = Habit(
            actor_id="local-single-user",
            name=f"{domain.title()} Habit",
            domain=domain,
            frequency_type="daily",
        )
        logs = [
            SessionLog(
                habit_id="habit-1",
                actor_id="local-single-user",
                local_date=date(2026, 12, 25),
            ),
            SessionLog(
                habit_id="habit-1",
                actor_id="local-single-user",
                local_date=date(2026, 12, 26),
            ),
        ]
        summary = compute_streak(habit, logs, as_of_date=date(2026, 12, 26))
        assert summary.current_streak == 2
        assert summary.longest_streak == 2
        assert summary.completed_today is True
        assert summary.total_sessions == 2


def test_unsupported_frequency_type_raises_value_error() -> None:
    habit = _HabitStub(frequency_type="monthly")
    with pytest.raises(ValueError, match="Unsupported frequency_type"):
        is_habit_scheduled_on(habit, date(2026, 12, 26))
