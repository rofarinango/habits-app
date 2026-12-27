import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context
from app.services.kettlebell import LB_TO_KG, from_kg, round_metric


async def _create_kb_habit(client: AsyncClient, name: str = "Kettlebell Practice") -> str:
    resp = await client.post(
        "/api/v1/habits",
        json={"name": name, "domain": "kettlebell", "frequency_type": "daily"},
    )
    assert resp.status_code == 201
    return str(resp.json()["id"])


async def _create_routine(
    client: AsyncClient,
    habit_id: str,
    *,
    name: str = "Simple & Sinister",
    default_weight_unit: str = "kg",
) -> dict[str, object]:
    resp = await client.post(
        "/api/v1/routines",
        json={
            "habit_id": habit_id,
            "name": name,
            "default_weight_unit": default_weight_unit,
            "exercises": [
                {
                    "name": "Two-Hand Swings",
                    "target_sets": 2,
                    "target_reps": 10,
                    "target_weight": 24,
                    "weight_unit": "kg",
                },
                {
                    "name": "Turkish Get-Up",
                    "target_sets": 1,
                    "target_reps": 2,
                    "target_weight": 16,
                    "weight_unit": "kg",
                },
            ],
        },
    )
    assert resp.status_code == 201
    return dict(resp.json())


async def test_complete_routine_session_persists_immutable_log_updates_streak_and_prev_session(
    client: AsyncClient,
) -> None:
    habit_id = await _create_kb_habit(client)
    routine = await _create_routine(client, habit_id)
    routine_id = str(routine["id"])
    exercises = routine["exercises"]
    assert isinstance(exercises, list)
    ex1_id = str(exercises[0]["id"])
    ex2_id = str(exercises[1]["id"])

    # Complete Workout #1 on 2026-12-25 (all kg)
    w1_resp = await client.post(
        f"/api/v1/routines/{routine_id}/sessions",
        params={"as_of_date": "2026-12-25"},
        json={
            "local_date": "2026-12-25",
            "notes": "  Felt crisp  ",
            "exercises": [
                {
                    "name": "Two-Hand Swings",
                    "routine_exercise_id": ex1_id,
                    "sets": [
                        {"reps": 10, "weight": 24, "weight_unit": "kg"},
                        {"reps": 10, "weight": 24, "weight_unit": "kg"},
                    ],
                },
                {
                    "name": "Turkish Get-Up",
                    "routine_exercise_id": ex2_id,
                    "sets": [{"reps": 2, "weight": 16, "weight_unit": "kg"}],
                },
            ],
        },
    )
    assert w1_resp.status_code == 201
    w1 = w1_resp.json()

    expected_w1_kg = 10 * 24 + 10 * 24 + 2 * 16  # 512.0 kg
    expected_w1_lb = round_metric(from_kg(expected_w1_kg, "lb"))

    assert w1["workout"]["total_sets"] == 3
    assert w1["workout"]["total_reps"] == 22
    assert w1["workout"]["total_volume_kg"] == 512.0
    assert w1["workout"]["total_volume_lb"] == expected_w1_lb
    assert w1["workout"]["display_unit"] == "kg"
    assert w1["workout"]["display_volume"] == 512.0
    assert w1["workout"]["notes"] == "Felt crisp"

    assert w1["session"]["habit_id"] == habit_id
    assert w1["session"]["quantity"] == 512.0
    assert w1["session"]["unit"] == "kg"
    assert w1["session"]["payload_json"]["kind"] == "kettlebell_workout"
    assert w1["session"]["payload_json"]["routine_id"] == routine_id

    assert w1["streak"]["current_streak"] == 1
    assert w1["streak"]["longest_streak"] == 1
    assert w1["streak"]["completed_today"] is True
    assert w1["streak"]["total_sessions"] == 1
    assert w1["streak"]["last_completed_date"] == "2026-12-25"

    # Dashboard reflects completed_today=True and streak=1 on 2026-12-25
    dash_resp = await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-25"})
    assert dash_resp.status_code == 200
    dash_items = dash_resp.json()["today_habits"]
    assert len(dash_items) == 1
    assert dash_items[0]["habit"]["id"] == habit_id
    assert dash_items[0]["completed_today"] is True
    assert dash_items[0]["habit"]["streak"]["current_streak"] == 1

    # Unified /api/v1/sessions includes the immutable workout log
    sessions_resp = await client.get("/api/v1/sessions")
    assert sessions_resp.status_code == 200
    assert sessions_resp.json()["total"] == 1
    assert sessions_resp.json()["items"][0]["id"] == w1["session"]["id"]

    # GET /api/v1/routines/{routine_id} returns exact logged performance as previous_session
    detail_1 = (await client.get(f"/api/v1/routines/{routine_id}")).json()
    assert detail_1["total_completions"] == 1
    assert detail_1["last_completed_date"] == "2026-12-25"
    prev_1 = detail_1["previous_session"]
    assert prev_1 is not None
    assert prev_1["session_id"] == w1["session"]["id"]
    assert prev_1["local_date"] == "2026-12-25"
    assert prev_1["total_volume_kg"] == 512.0
    assert [(s["reps"], s["weight"], s["weight_unit"]) for s in prev_1["exercises"][0]["sets"]] == [
        (10, 24.0, "kg"),
        (10, 24.0, "kg"),
    ]

    # Complete Workout #2 on 2026-12-26 (lb) -> streak increments to 2 & previous_session updates
    w2_resp = await client.post(
        f"/api/v1/routines/{routine_id}/sessions",
        params={"as_of_date": "2026-12-26"},
        json={
            "local_date": "2026-12-26",
            "exercises": [
                {
                    "name": "Two-Hand Swings",
                    "routine_exercise_id": ex1_id,
                    "sets": [{"reps": 10, "weight": 53, "weight_unit": "lb"}],
                }
            ],
        },
    )
    assert w2_resp.status_code == 201
    w2 = w2_resp.json()
    assert w2["streak"]["current_streak"] == 2
    assert w2["streak"]["total_sessions"] == 2

    detail_2 = (await client.get(f"/api/v1/routines/{routine_id}")).json()
    assert detail_2["total_completions"] == 2
    assert detail_2["last_completed_date"] == "2026-12-26"
    assert detail_2["previous_session"]["session_id"] == w2["session"]["id"]
    assert detail_2["previous_session"]["exercises"][0]["sets"] == [
        {"set_number": 1, "reps": 10, "weight": 53.0, "weight_unit": "lb"}
    ]


async def test_kettlebell_history_computes_mixed_unit_trends_filters_and_preserves_immutability(
    client: AsyncClient,
) -> None:
    habit_id = await _create_kb_habit(client, name="KB Strength")
    reading_habit_resp = await client.post(
        "/api/v1/habits",
        json={"name": "Daily Reading", "domain": "reading", "frequency_type": "daily"},
    )
    reading_habit_id = str(reading_habit_resp.json()["id"])

    # Log a non-kettlebell session to verify it is excluded from Kettlebell history
    non_kb_resp = await client.post(
        f"/api/v1/habits/{reading_habit_id}/sessions",
        json={"local_date": "2026-12-24", "quantity": 25, "unit": "pages"},
    )
    assert non_kb_resp.status_code == 201

    routine_a = await _create_routine(client, habit_id, name="Routine Alpha")
    routine_b = await _create_routine(client, habit_id, name="Routine Beta")
    routine_a_id = str(routine_a["id"])
    routine_b_id = str(routine_b["id"])

    # Session 1 (Routine Alpha, kg): 50 * 20 kg = 1000.0 kg
    s1 = (
        await client.post(
            f"/api/v1/routines/{routine_a_id}/sessions",
            json={
                "local_date": "2026-12-24",
                "exercises": [
                    {
                        "name": "Two-Hand Swings",
                        "sets": [{"reps": 50, "weight": 20, "weight_unit": "kg"}],
                    }
                ],
            },
        )
    ).json()

    # Session 2 (Routine Alpha, lb): 50 * 44 lb = 2200 lb = 997.903214 kg -> 997.9 kg
    s2 = (
        await client.post(
            f"/api/v1/routines/{routine_a_id}/sessions",
            json={
                "local_date": "2026-12-26",
                "exercises": [
                    {
                        "name": "Two-Hand Swings",
                        "sets": [{"reps": 50, "weight": 44, "weight_unit": "lb"}],
                    }
                ],
            },
        )
    ).json()

    # Session 3 (Routine Beta, kg): 10 * 16 kg = 160.0 kg
    s3 = (
        await client.post(
            f"/api/v1/routines/{routine_b_id}/sessions",
            json={
                "local_date": "2026-12-25",
                "exercises": [
                    {
                        "name": "Goblet Squat",
                        "sets": [{"reps": 10, "weight": 16, "weight_unit": "kg"}],
                    }
                ],
            },
        )
    ).json()

    # Rename Routine Alpha AFTER logging -> historical logs must retain snapshot "Routine Alpha"
    rename_resp = await client.patch(
        f"/api/v1/routines/{routine_a_id}",
        json={"name": "Routine Alpha Renamed"},
    )
    assert rename_resp.status_code == 200

    # Check Routine Alpha history in kg
    hist_kg = (
        await client.get(
            "/api/v1/kettlebell/history",
            params={"routine_id": routine_a_id, "display_unit": "kg"},
        )
    ).json()

    s2_kg = round_metric(50 * 44 * LB_TO_KG)
    expected_cum_kg = round_metric(1000.0 + s2_kg)

    assert hist_kg["display_unit"] == "kg"
    assert hist_kg["total_sessions"] == 2
    assert hist_kg["total_sets"] == 2
    assert hist_kg["total_reps"] == 100
    assert hist_kg["cumulative_volume"] == expected_cum_kg
    assert hist_kg["cumulative_volume_kg"] == expected_cum_kg
    assert [pt["session_id"] for pt in hist_kg["trend_points"]] == [
        s1["session"]["id"],
        s2["session"]["id"],
    ]
    assert hist_kg["trend_points"][0]["session_volume"] == 1000.0
    assert hist_kg["trend_points"][0]["cumulative_volume"] == 1000.0
    assert hist_kg["trend_points"][1]["session_volume"] == s2_kg
    assert hist_kg["trend_points"][1]["cumulative_volume"] == expected_cum_kg
    # Reverse-chronological items & preserved routine_name snapshot
    assert [item["session_id"] for item in hist_kg["items"]] == [
        s2["session"]["id"],
        s1["session"]["id"],
    ]
    assert all(item["routine_name"] == "Routine Alpha" for item in hist_kg["items"])

    # Check Routine Alpha history in lb
    hist_lb = (
        await client.get(
            "/api/v1/kettlebell/history",
            params={"routine_id": routine_a_id, "display_unit": "lb"},
        )
    ).json()

    expected_cum_lb = round_metric(from_kg(1000.0 + s2_kg, "lb"))
    assert hist_lb["display_unit"] == "lb"
    assert hist_lb["cumulative_volume"] == expected_cum_lb
    assert hist_lb["cumulative_volume_lb"] == expected_cum_lb
    assert hist_lb["trend_points"][0]["session_volume"] == round_metric(from_kg(1000.0, "lb"))
    assert hist_lb["trend_points"][1]["cumulative_volume"] == expected_cum_lb
    assert hist_lb["items"][1]["display_unit"] == "lb"
    assert hist_lb["items"][1]["display_volume"] == round_metric(from_kg(1000.0, "lb"))

    # Check date range & limit filters across all routines
    date_filtered = (
        await client.get(
            "/api/v1/kettlebell/history",
            params={
                "habit_id": habit_id,
                "from_date": "2026-12-25",
                "to_date": "2026-12-25",
            },
        )
    ).json()
    assert date_filtered["total_sessions"] == 1
    assert date_filtered["items"][0]["session_id"] == s3["session"]["id"]

    limited = (
        await client.get(
            "/api/v1/kettlebell/history",
            params={"limit": 1},
        )
    ).json()
    assert limited["total_sessions"] == 3
    assert len(limited["items"]) == 1
    assert limited["items"][0]["session_id"] == s2["session"]["id"]


async def test_complete_session_blocks_archived_routine_or_habit_and_rejects_bad_payloads(
    client: AsyncClient,
) -> None:
    habit_id = await _create_kb_habit(client)
    routine = await _create_routine(client, habit_id)
    routine_id = str(routine["id"])

    valid_payload = {
        "exercises": [
            {
                "name": "Swings",
                "sets": [{"reps": 10, "weight": 24, "weight_unit": "kg"}],
            }
        ]
    }

    # Archived routine -> 409 Conflict
    await client.post(f"/api/v1/routines/{routine_id}/archive")
    archived_routine_resp = await client.post(
        f"/api/v1/routines/{routine_id}/sessions",
        json=valid_payload,
    )
    assert archived_routine_resp.status_code == 409

    # Restore routine, archive parent habit -> 409 Conflict
    await client.post(f"/api/v1/routines/{routine_id}/restore")
    await client.post(f"/api/v1/habits/{habit_id}/archive")
    archived_habit_resp = await client.post(
        f"/api/v1/routines/{routine_id}/sessions",
        json=valid_payload,
    )
    assert archived_habit_resp.status_code == 409

    # Restore parent habit and verify validation errors (422)
    await client.post(f"/api/v1/habits/{habit_id}/restore")
    bad_payloads: list[dict[str, object]] = [
        {"exercises": []},
        {"exercises": [{"name": "   ", "sets": [{"reps": 10, "weight": 24, "weight_unit": "kg"}]}]},
        {"exercises": [{"name": "Swings", "sets": []}]},
        {
            "exercises": [
                {"name": "Swings", "sets": [{"reps": 0, "weight": 24, "weight_unit": "kg"}]}
            ]
        },
        {
            "exercises": [
                {"name": "Swings", "sets": [{"reps": 10, "weight": -1, "weight_unit": "kg"}]}
            ]
        },
        {
            "exercises": [
                {"name": "Swings", "sets": [{"reps": 10, "weight": 24, "weight_unit": "stones"}]}
            ]
        },
        {**valid_payload, "actor_id": "spoofed"},
    ]
    for bad_payload in bad_payloads:
        bad_resp = await client.post(f"/api/v1/routines/{routine_id}/sessions", json=bad_payload)
        assert bad_resp.status_code == 422

    # Invalid display_unit query parameter -> 422
    bad_unit = await client.get("/api/v1/kettlebell/history", params={"display_unit": "stones"})
    assert bad_unit.status_code == 422


@pytest.mark.parametrize("method", ["PUT", "PATCH", "DELETE"])
async def test_kettlebell_session_and_history_endpoints_enforce_immutability(
    client: AsyncClient,
    method: str,
) -> None:
    habit_id = await _create_kb_habit(client)
    routine = await _create_routine(client, habit_id)
    routine_id = str(routine["id"])

    sessions_resp = await client.request(method, f"/api/v1/routines/{routine_id}/sessions")
    assert sessions_resp.status_code == 405

    history_resp = await client.request(method, "/api/v1/kettlebell/history")
    assert history_resp.status_code == 405


async def test_kettlebell_endpoints_enforce_actor_id_isolation(
    app: FastAPI,
    client: AsyncClient,
) -> None:
    habit_id = await _create_kb_habit(client)
    routine = await _create_routine(client, habit_id)
    routine_id = str(routine["id"])

    logged = await client.post(
        f"/api/v1/routines/{routine_id}/sessions",
        json={
            "local_date": "2026-12-26",
            "exercises": [
                {
                    "name": "Swings",
                    "sets": [{"reps": 10, "weight": 24, "weight_unit": "kg"}],
                }
            ],
        },
    )
    assert logged.status_code == 201

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        post_resp = await client.post(
            f"/api/v1/routines/{routine_id}/sessions",
            json={
                "exercises": [
                    {
                        "name": "Swings",
                        "sets": [{"reps": 10, "weight": 24, "weight_unit": "kg"}],
                    }
                ]
            },
        )
        assert post_resp.status_code == 404

        hist_resp = await client.get("/api/v1/kettlebell/history")
        assert hist_resp.status_code == 200
        hist = hist_resp.json()
        assert hist["total_sessions"] == 0
        assert hist["cumulative_volume"] == 0.0
        assert hist["trend_points"] == []
        assert hist["items"] == []

        filtered_hist = await client.get(
            "/api/v1/kettlebell/history",
            params={"routine_id": routine_id, "habit_id": habit_id},
        )
        assert filtered_hist.status_code == 200
        assert filtered_hist.json()["total_sessions"] == 0
        assert filtered_hist.json()["items"] == []
    finally:
        app.dependency_overrides.clear()
