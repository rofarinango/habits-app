from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context


async def _create_kettlebell_habit(
    client: AsyncClient,
    *,
    name: str = "Kettlebell Training",
) -> str:
    response = await client.post(
        "/api/v1/habits",
        json={
            "name": name,
            "domain": "kettlebell",
            "frequency_type": "daily",
        },
    )
    assert response.status_code == 201
    return str(response.json()["id"])


async def test_kettlebell_exercises_catalog_endpoint(client: AsyncClient) -> None:
    response = await client.get("/api/v1/kettlebell/exercises")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 8
    assert len(body["items"]) == 8

    keys = {item["animation_key"] for item in body["items"]}
    assert keys == {
        "two_hand_swing",
        "goblet_squat",
        "turkish_get_up",
        "kettlebell_clean",
        "overhead_press",
        "kettlebell_snatch",
        "kettlebell_row",
        "kettlebell_deadlift",
    }
    for item in body["items"]:
        assert item["default_reps"] >= 1
        assert item["default_weight_kg"] > 0
        assert item["default_weight_lb"] > 0
        assert len(item["form_cues"]) >= 2


async def test_daily_kettlebell_workout_endpoint_is_deterministic_and_validates_bounds(
    client: AsyncClient,
) -> None:
    first = await client.get(
        "/api/v1/kettlebell/daily-workout",
        params={"duration_minutes": 20, "local_date": "2026-12-27", "weight_unit": "kg"},
    )
    second = await client.get(
        "/api/v1/kettlebell/daily-workout",
        params={"duration_minutes": 20, "local_date": "2026-12-27", "weight_unit": "kg"},
    )
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json() == second.json()

    workout = first.json()
    assert workout["workout_key"] == "kb-daily-2026-12-27-20m"
    assert workout["duration_minutes"] == 20
    assert workout["weight_unit"] == "kg"
    assert len(workout["exercises"]) == 4
    for ex in workout["exercises"]:
        assert ex["animation_key"]
        assert len(ex["form_cues"]) >= 2

    # lb unit returns lb targets
    lb_resp = await client.get(
        "/api/v1/kettlebell/daily-workout",
        params={"duration_minutes": 15, "local_date": "2026-12-27", "weight_unit": "lb"},
    )
    assert lb_resp.status_code == 200
    assert lb_resp.json()["weight_unit"] == "lb"
    assert all(ex["weight_unit"] == "lb" for ex in lb_resp.json()["exercises"])

    # Out-of-bounds durations return 422
    too_short = await client.get(
        "/api/v1/kettlebell/daily-workout",
        params={"duration_minutes": 4},
    )
    too_long = await client.get(
        "/api/v1/kettlebell/daily-workout",
        params={"duration_minutes": 61},
    )
    assert too_short.status_code == 422
    assert too_long.status_code == 422


async def test_complete_daily_workout_updates_streak_achievements_history_and_dashboard(
    client: AsyncClient,
) -> None:
    habit_id = await _create_kettlebell_habit(client)
    daily_resp = await client.get(
        "/api/v1/kettlebell/daily-workout",
        params={"duration_minutes": 20, "local_date": "2026-12-27", "weight_unit": "kg"},
    )
    assert daily_resp.status_code == 200
    daily = daily_resp.json()

    complete_resp = await client.post(
        "/api/v1/kettlebell/daily-workout/sessions",
        params={"as_of_date": "2026-12-27"},
        json={
            "habit_id": habit_id,
            "duration_minutes": 20,
            "workout_name": daily["name"],
            "workout_key": daily["workout_key"],
            "weight_unit": "kg",
            "local_date": "2026-12-27",
            "notes": "Felt snappy on hinges",
            "exercises": [
                {
                    "name": daily["exercises"][0]["name"],
                    "sets": [
                        {"reps": 15, "weight": 16.0, "weight_unit": "kg"},
                        {"reps": 15, "weight": 16.0, "weight_unit": "kg"},
                    ],
                }
            ],
        },
    )
    assert complete_resp.status_code == 201
    created = complete_resp.json()
    assert created["workout"]["routine_id"] is None
    assert created["workout"]["source"] == "daily_generated"
    assert created["workout"]["duration_minutes"] == 20
    assert created["workout"]["total_volume_kg"] == 480.0
    assert created["streak"]["current_streak"] == 1
    assert created["streak"]["completed_today"] is True

    # Kettlebell first-workout milestone achievement unlocked automatically
    unlocked_keys = {ach["key"] for ach in created["newly_unlocked_achievements"]}
    assert "first_kettlebell_workout" in unlocked_keys

    # History surfaces duration_minutes and daily_generated source
    history_resp = await client.get("/api/v1/kettlebell/history", params={"display_unit": "kg"})
    assert history_resp.status_code == 200
    history = history_resp.json()
    assert history["total_sessions"] == 1
    assert history["cumulative_volume_kg"] == 480.0
    assert history["items"][0]["source"] == "daily_generated"
    assert history["items"][0]["duration_minutes"] == 20
    assert history["items"][0]["routine_id"] is None

    # Dashboard aggregates today_workout_minutes
    dashboard_resp = await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-27"})
    assert dashboard_resp.status_code == 200
    assert dashboard_resp.json()["summary"]["today_workout_minutes"] == 20

    # Append-only immutability: PUT/PATCH/DELETE rejected with 405
    for method in ("put", "patch", "delete"):
        verb_resp = await getattr(client, method)("/api/v1/kettlebell/daily-workout/sessions")
        assert verb_resp.status_code == 405


async def test_complete_daily_workout_enforces_actor_isolation_domain_and_archive_guards(
    app: FastAPI,
    client: AsyncClient,
) -> None:
    actor_a_habit = await _create_kettlebell_habit(client)

    # Another actor cannot log against Actor A's habit -> 404
    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        cross_actor = await client.post(
            "/api/v1/kettlebell/daily-workout/sessions",
            json={
                "habit_id": actor_a_habit,
                "duration_minutes": 15,
                "workout_name": "Daily Kettlebell",
                "exercises": [
                    {"name": "Two-Hand Kettlebell Swing", "sets": [{"reps": 10, "weight": 16.0}]}
                ],
            },
        )
        assert cross_actor.status_code == 404
    finally:
        app.dependency_overrides.pop(get_request_context, None)

    # Non-kettlebell habit -> 422
    reading_resp = await client.post(
        "/api/v1/habits",
        json={"name": "Daily Reading", "domain": "reading", "frequency_type": "daily"},
    )
    assert reading_resp.status_code == 201
    reading_habit_id = reading_resp.json()["id"]

    wrong_domain = await client.post(
        "/api/v1/kettlebell/daily-workout/sessions",
        json={
            "habit_id": reading_habit_id,
            "duration_minutes": 15,
            "workout_name": "Daily Kettlebell",
            "exercises": [
                {"name": "Two-Hand Kettlebell Swing", "sets": [{"reps": 10, "weight": 16.0}]}
            ],
        },
    )
    assert wrong_domain.status_code == 422

    # Archived kettlebell habit -> 409
    kb_habit = await _create_kettlebell_habit(client)
    archive_resp = await client.post(f"/api/v1/habits/{kb_habit}/archive")
    assert archive_resp.status_code == 200

    archived_attempt = await client.post(
        "/api/v1/kettlebell/daily-workout/sessions",
        json={
            "habit_id": kb_habit,
            "duration_minutes": 15,
            "workout_name": "Daily Kettlebell",
            "exercises": [
                {"name": "Two-Hand Kettlebell Swing", "sets": [{"reps": 10, "weight": 16.0}]}
            ],
        },
    )
    assert archived_attempt.status_code == 409


async def test_custom_routine_animation_key_validation_fallback_and_optional_duration(
    client: AsyncClient,
) -> None:
    habit_id = await _create_kettlebell_habit(client)

    # Invalid explicit animation_key -> 422
    bad_routine = await client.post(
        "/api/v1/routines",
        json={
            "habit_id": habit_id,
            "name": "Invalid Animation Routine",
            "exercises": [
                {
                    "name": "Custom Exercise",
                    "target_sets": 3,
                    "target_reps": 10,
                    "target_weight": 16.0,
                    "weight_unit": "kg",
                    "animation_key": "nonexistent_move",
                }
            ],
        },
    )
    assert bad_routine.status_code == 422

    # Explicit animation_key, automatic name-matching fallback, and unmatched custom exercise
    good_routine = await client.post(
        "/api/v1/routines",
        json={
            "habit_id": habit_id,
            "name": "Mixed Animation Routine",
            "exercises": [
                {
                    "name": "Custom Pull",
                    "target_sets": 3,
                    "target_reps": 10,
                    "target_weight": 16.0,
                    "weight_unit": "kg",
                    "animation_key": "kettlebell_row",
                },
                {
                    "name": "Kettlebell Swings",
                    "target_sets": 5,
                    "target_reps": 15,
                    "target_weight": 16.0,
                    "weight_unit": "kg",
                },
                {
                    "name": "Farmer Carry",
                    "target_sets": 3,
                    "target_reps": 1,
                    "target_weight": 20.0,
                    "weight_unit": "kg",
                },
            ],
        },
    )
    assert good_routine.status_code == 201
    routine = good_routine.json()
    exercises = routine["exercises"]
    assert exercises[0]["animation_key"] == "kettlebell_row"
    assert len(exercises[0]["form_cues"]) >= 2
    assert exercises[1]["animation_key"] == "two_hand_swing"
    assert len(exercises[1]["form_cues"]) >= 2
    assert exercises[2]["animation_key"] is None
    assert exercises[2]["form_cues"] == []

    # Optional duration_minutes on custom routine session completion
    session_resp = await client.post(
        f"/api/v1/routines/{routine['id']}/sessions",
        params={"as_of_date": "2026-12-27"},
        json={
            "local_date": "2026-12-27",
            "duration_minutes": 25,
            "exercises": [
                {
                    "name": "Kettlebell Swings",
                    "routine_exercise_id": exercises[1]["id"],
                    "sets": [{"reps": 15, "weight": 16.0, "weight_unit": "kg"}],
                }
            ],
        },
    )
    assert session_resp.status_code == 201
    session_body = session_resp.json()
    assert session_body["workout"]["source"] == "routine"
    assert session_body["workout"]["duration_minutes"] == 25

    dashboard_resp = await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-27"})
    assert dashboard_resp.status_code == 200
    assert dashboard_resp.json()["summary"]["today_workout_minutes"] == 25
