import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context


async def test_create_and_list_daily_and_weekly_habits(client: AsyncClient) -> None:
    daily_resp = await client.post(
        "/api/v1/habits",
        json={
            "name": "  Morning Mobility  ",
            "description": "15 minutes of joint prep",
            "domain": "generic",
            "frequency_type": "daily",
            "target_value": 15,
            "unit": "min",
            "config_json": {"reminder": "morning"},
        },
    )
    assert daily_resp.status_code == 201
    daily = daily_resp.json()
    assert daily["name"] == "Morning Mobility"
    assert daily["description"] == "15 minutes of joint prep"
    assert daily["domain"] == "generic"
    assert daily["frequency_type"] == "daily"
    assert daily["target_weekdays"] is None
    assert daily["target_value"] == 15.0
    assert daily["unit"] == "min"
    assert daily["config_json"] == {"reminder": "morning"}
    assert daily["is_archived"] is False
    assert daily["streak"] == {
        "current_streak": 0,
        "longest_streak": 0,
        "completed_today": False,
        "total_sessions": 0,
        "last_completed_date": None,
    }

    weekly_resp = await client.post(
        "/api/v1/habits",
        json={
            "name": "Kettlebell Practice",
            "domain": "kettlebell",
            "frequency_type": "weekly_days",
            "target_weekdays": [5, 1, 3, 1],
        },
    )
    assert weekly_resp.status_code == 201
    weekly = weekly_resp.json()
    assert weekly["target_weekdays"] == [1, 3, 5]
    assert weekly["domain"] == "kettlebell"

    list_resp = await client.get("/api/v1/habits")
    assert list_resp.status_code == 200
    body = list_resp.json()
    assert body["total"] == 2
    assert [item["id"] for item in body["items"]] == [daily["id"], weekly["id"]]

    filtered_resp = await client.get("/api/v1/habits", params={"domain": "kettlebell"})
    assert filtered_resp.status_code == 200
    assert filtered_resp.json()["total"] == 1
    assert filtered_resp.json()["items"][0]["id"] == weekly["id"]


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "   "},
        {"name": "Weekly Missing Days", "frequency_type": "weekly_days"},
        {"name": "Weekly Empty Days", "frequency_type": "weekly_days", "target_weekdays": []},
        {"name": "Invalid Day 0", "frequency_type": "weekly_days", "target_weekdays": [0, 2]},
        {"name": "Invalid Day 8", "frequency_type": "weekly_days", "target_weekdays": [1, 8]},
        {"name": "Daily With Days", "frequency_type": "daily", "target_weekdays": [1, 3]},
        {"name": "Zero Target", "target_value": 0},
        {"name": "Negative Target", "target_value": -5},
        {"name": "Actor Spoof", "actor_id": "other-actor"},
    ],
)
async def test_create_habit_validation_rejects_invalid_payloads(
    client: AsyncClient,
    payload: dict[str, object],
) -> None:
    response = await client.post("/api/v1/habits", json=payload)
    assert response.status_code == 422


async def test_get_update_archive_and_restore_habit_lifecycle(client: AsyncClient) -> None:
    created = (
        await client.post(
            "/api/v1/habits",
            json={
                "name": "Daily Reading",
                "domain": "reading",
                "target_value": 20,
                "unit": "pages",
            },
        )
    ).json()
    habit_id = created["id"]

    fetched = await client.get(f"/api/v1/habits/{habit_id}")
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "Daily Reading"

    # Invalid schedule switch: weekly_days without target_weekdays
    bad_patch = await client.patch(
        f"/api/v1/habits/{habit_id}",
        json={"frequency_type": "weekly_days"},
    )
    assert bad_patch.status_code == 422

    # Valid switch to weekly_days and clear target_value
    patched = await client.patch(
        f"/api/v1/habits/{habit_id}",
        json={
            "name": "Deep Reading",
            "frequency_type": "weekly_days",
            "target_weekdays": [6, 2],
            "target_value": None,
            "unit": None,
        },
    )
    assert patched.status_code == 200
    updated = patched.json()
    assert updated["name"] == "Deep Reading"
    assert updated["frequency_type"] == "weekly_days"
    assert updated["target_weekdays"] == [2, 6]
    assert updated["target_value"] is None
    assert updated["unit"] is None

    # Switch back to daily clears target_weekdays automatically
    back_to_daily = await client.patch(
        f"/api/v1/habits/{habit_id}",
        json={"frequency_type": "daily"},
    )
    assert back_to_daily.status_code == 200
    assert back_to_daily.json()["frequency_type"] == "daily"
    assert back_to_daily.json()["target_weekdays"] is None

    # Archive hides habit from default list, include_archived=true exposes it
    archived = await client.post(f"/api/v1/habits/{habit_id}/archive")
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True

    active_list = await client.get("/api/v1/habits")
    assert active_list.json()["total"] == 0

    all_list = await client.get("/api/v1/habits", params={"include_archived": "true"})
    assert all_list.json()["total"] == 1
    assert all_list.json()["items"][0]["is_archived"] is True

    # Restore brings it back to active list
    restored = await client.post(f"/api/v1/habits/{habit_id}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
    assert (await client.get("/api/v1/habits")).json()["total"] == 1


async def test_habit_not_found_and_actor_isolation(app: FastAPI, client: AsyncClient) -> None:
    missing = await client.get("/api/v1/habits/non-existent-id")
    assert missing.status_code == 404

    created = (await client.post("/api/v1/habits", json={"name": "Actor A Habit"})).json()
    habit_id = created["id"]

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        list_b = await client.get("/api/v1/habits")
        assert list_b.status_code == 200
        assert list_b.json()["total"] == 0

        assert (await client.get(f"/api/v1/habits/{habit_id}")).status_code == 404
        assert (
            await client.patch(f"/api/v1/habits/{habit_id}", json={"name": "Hijack"})
        ).status_code == 404
        assert (await client.post(f"/api/v1/habits/{habit_id}/archive")).status_code == 404
        assert (await client.post(f"/api/v1/habits/{habit_id}/restore")).status_code == 404
    finally:
        app.dependency_overrides.clear()
