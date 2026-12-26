from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

import pytest

from app.services.kettlebell import (
    LB_TO_KG,
    PerformedExerciseInput,
    PerformedSetInput,
    build_kettlebell_payload,
    compute_volume_trends,
    compute_workout_totals,
    extract_previous_workout,
    from_kg,
    round_metric,
    to_kg,
)


@dataclass
class _SessionLogStub:
    id: str
    local_date: date
    logged_at: datetime
    quantity: float | None
    payload_json: dict[str, Any]


def test_exact_kg_lb_conversions_and_validation() -> None:
    assert to_kg(24.0, "kg") == 24.0
    assert to_kg(1.0, "lb") == pytest.approx(LB_TO_KG)
    assert from_kg(LB_TO_KG, "lb") == pytest.approx(1.0)
    assert round_metric(from_kg(to_kg(53.0, "lb"), "lb")) == 53.0

    with pytest.raises(ValueError, match="non-negative"):
        to_kg(-1.0, "kg")
    with pytest.raises(ValueError, match="non-negative"):
        from_kg(-5.0, "lb")


def test_compute_workout_totals_supports_mixed_units_and_zero_weight_sets() -> None:
    totals = compute_workout_totals(
        [
            PerformedExerciseInput(
                name="Two-Hand Swings",
                routine_exercise_id="ex-1",
                sets=(
                    PerformedSetInput(reps=10, weight=24.0, weight_unit="kg"),
                    PerformedSetInput(reps=10, weight=53.0, weight_unit="lb"),
                ),
            ),
            PerformedExerciseInput(
                name="Halo Warmup",
                routine_exercise_id="ex-2",
                sets=(PerformedSetInput(reps=10, weight=0.0, weight_unit="kg"),),
            ),
        ]
    )

    expected_swings_kg = 10 * 24.0 + 10 * 53.0 * LB_TO_KG
    assert totals.total_sets == 3
    assert totals.total_reps == 30
    assert totals.total_volume_kg == round_metric(expected_swings_kg)
    assert totals.total_volume_lb == round_metric(from_kg(expected_swings_kg, "lb"))
    assert totals.exercises[0].total_volume_kg == round_metric(expected_swings_kg)
    assert totals.exercises[1].total_volume_kg == 0.0
    assert totals.exercises[1].total_volume_lb == 0.0


def test_extract_previous_workout_picks_latest_matching_routine_and_ignores_others() -> None:
    totals_old = compute_workout_totals(
        [
            PerformedExerciseInput(
                name="Swings",
                routine_exercise_id="ex-1",
                sets=(PerformedSetInput(reps=10, weight=16.0, weight_unit="kg"),),
            )
        ]
    )
    totals_latest = compute_workout_totals(
        [
            PerformedExerciseInput(
                name="Swings",
                routine_exercise_id="ex-1",
                sets=(
                    PerformedSetInput(reps=10, weight=24.0, weight_unit="kg"),
                    PerformedSetInput(reps=12, weight=24.0, weight_unit="kg"),
                ),
            )
        ]
    )

    logs = [
        _SessionLogStub(
            id="non-kb",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 12, 0, tzinfo=UTC),
            quantity=20.0,
            payload_json={"kind": "reading"},
        ),
        _SessionLogStub(
            id="other-routine",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 11, 0, tzinfo=UTC),
            quantity=totals_old.total_volume_kg,
            payload_json=build_kettlebell_payload(
                routine_id="routine-2",
                routine_name="Other",
                default_weight_unit="kg",
                totals=totals_old,
            ),
        ),
        _SessionLogStub(
            id="sess-old",
            local_date=date(2026, 12, 22),
            logged_at=datetime(2026, 12, 22, 8, 0, tzinfo=UTC),
            quantity=totals_old.total_volume_kg,
            payload_json=build_kettlebell_payload(
                routine_id="routine-1",
                routine_name="Simple & Sinister",
                default_weight_unit="kg",
                totals=totals_old,
            ),
        ),
        _SessionLogStub(
            id="sess-new",
            local_date=date(2026, 12, 25),
            logged_at=datetime(2026, 12, 25, 8, 0, tzinfo=UTC),
            quantity=totals_latest.total_volume_kg,
            payload_json=build_kettlebell_payload(
                routine_id="routine-1",
                routine_name="Simple & Sinister",
                default_weight_unit="kg",
                totals=totals_latest,
            ),
        ),
    ]

    assert extract_previous_workout(logs, "missing-routine") is None

    prev = extract_previous_workout(logs, "routine-1")
    assert prev is not None
    assert prev.session_id == "sess-new"
    assert prev.local_date == date(2026, 12, 25)
    assert prev.total_volume_kg == 528.0
    assert len(prev.exercises) == 1
    assert prev.exercises[0].total_reps == 22
    assert [(s.reps, s.weight, s.weight_unit) for s in prev.exercises[0].sets] == [
        (10, 24.0, "kg"),
        (12, 24.0, "kg"),
    ]


def test_compute_volume_trends_aggregates_mixed_unit_sessions_in_kg_and_lb() -> None:
    session_1_totals = compute_workout_totals(
        [
            PerformedExerciseInput(
                name="Swings",
                sets=(PerformedSetInput(reps=50, weight=20.0, weight_unit="kg"),),
            )
        ]
    )  # 1000.0 kg
    session_2_totals = compute_workout_totals(
        [
            PerformedExerciseInput(
                name="Swings",
                sets=(PerformedSetInput(reps=50, weight=44.0, weight_unit="lb"),),
            )
        ]
    )  # 2200 lb = 997.903214 kg -> 997.9 kg

    logs = [
        # Out-of-order input to verify chronological sorting
        _SessionLogStub(
            id="s2",
            local_date=date(2026, 12, 26),
            logged_at=datetime(2026, 12, 26, 9, 0, tzinfo=UTC),
            quantity=session_2_totals.total_volume_kg,
            payload_json=build_kettlebell_payload(
                routine_id="r1",
                routine_name="S&S",
                default_weight_unit="lb",
                totals=session_2_totals,
            ),
        ),
        _SessionLogStub(
            id="s1",
            local_date=date(2026, 12, 24),
            logged_at=datetime(2026, 12, 24, 9, 0, tzinfo=UTC),
            quantity=session_1_totals.total_volume_kg,
            payload_json=build_kettlebell_payload(
                routine_id="r1",
                routine_name="S&S",
                default_weight_unit="kg",
                totals=session_1_totals,
            ),
        ),
    ]

    trends_kg = compute_volume_trends(logs, display_unit="kg")
    assert trends_kg.display_unit == "kg"
    assert trends_kg.total_sessions == 2
    assert trends_kg.total_sets == 2
    assert trends_kg.total_reps == 100
    assert trends_kg.cumulative_volume_kg == round_metric(1000.0 + session_2_totals.total_volume_kg)
    assert [p.session_id for p in trends_kg.trend_points] == ["s1", "s2"]
    assert trends_kg.trend_points[0].cumulative_volume == 1000.0
    assert trends_kg.trend_points[1].cumulative_volume == trends_kg.cumulative_volume

    trends_lb = compute_volume_trends(logs, display_unit="lb")
    assert trends_lb.display_unit == "lb"
    assert trends_lb.cumulative_volume == round_metric(
        from_kg(1000.0 + session_2_totals.total_volume_kg, "lb")
    )
    assert trends_lb.trend_points[0].session_volume == round_metric(from_kg(1000.0, "lb"))
    assert trends_lb.trend_points[1].cumulative_volume == trends_lb.cumulative_volume
