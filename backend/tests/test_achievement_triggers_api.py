from datetime import date, timedelta

from httpx import AsyncClient


async def test_kettlebell_and_reading_triggers_unlock_all_three_categories_permanently(
    client: AsyncClient,
) -> None:
    # 1. Kettlebell workout >= 500 kg unlocks milestone, streak, and volume in one flow
    kb_habit = (
        await client.post(
            "/api/v1/habits",
            json={"name": "Kettlebell Training", "domain": "kettlebell", "frequency_type": "daily"},
        )
    ).json()
    routine = (
        await client.post(
            "/api/v1/routines",
            json={
                "habit_id": kb_habit["id"],
                "name": "Simple & Sinister",
                "default_weight_unit": "kg",
                "exercises": [
                    {
                        "name": "Two-Hand Swings",
                        "target_sets": 2,
                        "target_reps": 10,
                        "target_weight": 26,
                        "weight_unit": "kg",
                    }
                ],
            },
        )
    ).json()

    kb_resp = await client.post(
        f"/api/v1/routines/{routine['id']}/sessions",
        params={"as_of_date": "2026-12-25"},
        json={
            "local_date": "2026-12-25",
            "exercises": [
                {
                    "name": "Two-Hand Swings",
                    "sets": [
                        {"reps": 10, "weight": 26, "weight_unit": "kg"},
                        {"reps": 10, "weight": 26, "weight_unit": "kg"},
                    ],
                }
            ],
        },
    )
    assert kb_resp.status_code == 201
    kb_unlocked = kb_resp.json()["newly_unlocked_achievements"]
    kb_keys = {item["key"] for item in kb_unlocked}
    assert kb_keys == {"first_session", "first_kettlebell_workout", "streak_1d", "kb_volume_500kg"}
    assert {item["category"] for item in kb_unlocked} == {"milestone", "streak", "volume"}
    assert all(item["unlocked_at"] is not None for item in kb_unlocked)

    first_step_ts = next(
        item["unlocked_at"] for item in kb_unlocked if item["key"] == "first_session"
    )

    # 2. Re-logging does NOT duplicate already unlocked achievements
    kb_resp_2 = await client.post(
        f"/api/v1/routines/{routine['id']}/sessions",
        params={"as_of_date": "2026-12-25"},
        json={
            "local_date": "2026-12-25",
            "exercises": [
                {
                    "name": "Two-Hand Swings",
                    "sets": [{"reps": 10, "weight": 24, "weight_unit": "kg"}],
                }
            ],
        },
    )
    assert kb_resp_2.status_code == 201
    assert kb_resp_2.json()["newly_unlocked_achievements"] == []

    # 3. Reading session of 100 pages + mark_completed unlocks reading volume + book milestone
    read_habit = (
        await client.post(
            "/api/v1/habits",
            json={"name": "Daily Reading", "domain": "reading", "frequency_type": "daily"},
        )
    ).json()
    book_1 = (
        await client.post(
            "/api/v1/books",
            json={
                "habit_id": read_habit["id"],
                "title": "Deep Work",
                "author": "Cal Newport",
                "total_pages": 300,
            },
        )
    ).json()

    read_resp = await client.post(
        f"/api/v1/books/{book_1['id']}/sessions",
        params={"as_of_date": "2026-12-26"},
        json={
            "quantity": 100,
            "unit": "pages",
            "local_date": "2026-12-26",
            "mark_completed": True,
        },
    )
    assert read_resp.status_code == 201
    read_keys = {item["key"] for item in read_resp.json()["newly_unlocked_achievements"]}
    assert read_keys == {"reading_pages_100", "first_book_completed"}

    # 4. Dashboard reflects live unlocked summary & catalog keeps original timestamps permanently
    dash = (await client.get("/api/v1/dashboard", params={"as_of_date": "2027-01-15"})).json()
    assert dash["achievements_summary"]["total_count"] == 14
    assert dash["achievements_summary"]["unlocked_count"] == 6
    assert len(dash["achievements_summary"]["recent_unlocks"]) == 3

    catalog = (await client.get("/api/v1/achievements", params={"as_of_date": "2027-01-15"})).json()
    by_key = {item["key"]: item for item in catalog["items"]}
    assert by_key["first_session"]["unlocked_at"] == first_step_ts
    assert by_key["streak_1d"]["status"] == "unlocked"


async def test_manual_book_completion_status_triggers_book_milestone_achievement(
    client: AsyncClient,
) -> None:
    read_habit = (
        await client.post(
            "/api/v1/habits",
            json={"name": "Reading", "domain": "reading", "frequency_type": "daily"},
        )
    ).json()
    book = (
        await client.post(
            "/api/v1/books",
            json={"habit_id": read_habit["id"], "title": "Meditations", "author": "Marcus"},
        )
    ).json()

    status_resp = await client.post(
        f"/api/v1/books/{book['id']}/status",
        json={"status": "completed"},
    )
    assert status_resp.status_code == 200
    body = status_resp.json()
    assert body["status"] == "completed"
    unlocked_keys = {item["key"] for item in body["newly_unlocked_achievements"]}
    assert unlocked_keys == {"first_book_completed"}


async def test_domain_extensibility_tracks_new_habit_type_and_unlocks_streak_achievements(
    client: AsyncClient,
) -> None:
    """Launch Success Criterion #4: track a brand-new habit type with zero engine changes."""
    meditation = (
        await client.post(
            "/api/v1/habits",
            json={
                "name": "Morning Meditation",
                "description": "Breath awareness",
                "domain": "generic",
                "frequency_type": "daily",
                "target_value": 10,
                "unit": "min",
                "config_json": {"custom_type": "meditation", "style": "vipassana"},
            },
        )
    ).json()
    assert meditation["config_json"] == {"custom_type": "meditation", "style": "vipassana"}

    start = date(2026, 12, 20)
    last_response_body: dict[str, object] = {}
    for offset in range(7):
        day = (start + timedelta(days=offset)).isoformat()
        resp = await client.post(
            f"/api/v1/habits/{meditation['id']}/sessions",
            params={"as_of_date": day},
            json={"local_date": day, "quantity": 10, "unit": "min"},
        )
        assert resp.status_code == 201
        last_response_body = dict(resp.json())

    streak = last_response_body["streak"]
    assert isinstance(streak, dict)
    assert streak["current_streak"] == 7
    assert streak["longest_streak"] == 7

    day7_unlocked = last_response_body["newly_unlocked_achievements"]
    assert isinstance(day7_unlocked, list)
    assert {item["key"] for item in day7_unlocked} == {"streak_7d"}
