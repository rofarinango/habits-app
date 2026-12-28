from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context


async def test_dashboard_empty_state(client: AsyncClient) -> None:
    response = await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-26"})
    assert response.status_code == 200
    body = response.json()
    assert body["as_of_date"] == "2026-12-26"
    assert body["summary"] == {
        "total_active_habits": 0,
        "scheduled_today_count": 0,
        "completed_today_count": 0,
        "today_workout_minutes": 0,
    }
    assert body["today_habits"] == []
    assert body["active_books"] == []
    assert body["achievements_summary"] == {
        "total_count": 14,
        "unlocked_count": 0,
        "recent_unlocks": [],
    }
    assert body["recent_sessions"] == []


async def test_dashboard_aggregates_schedule_progress_streaks_and_ordering(
    client: AsyncClient,
) -> None:
    # 2026-12-26 is Saturday (ISO weekday 6)
    completed_daily = (
        await client.post(
            "/api/v1/habits",
            json={"name": "Hydration", "frequency_type": "daily"},
        )
    ).json()
    rest_day_weekly = (
        await client.post(
            "/api/v1/habits",
            json={
                "name": "Kettlebell MWF",
                "domain": "kettlebell",
                "frequency_type": "weekly_days",
                "target_weekdays": [1, 3, 5],
            },
        )
    ).json()
    pending_daily = (
        await client.post(
            "/api/v1/habits",
            json={
                "name": "Reading",
                "domain": "reading",
                "frequency_type": "daily",
                "target_value": 20,
                "unit": "pages",
            },
        )
    ).json()
    archived_habit = (await client.post("/api/v1/habits", json={"name": "Archived Habit"})).json()
    await client.post(f"/api/v1/habits/{archived_habit['id']}/archive")

    # Log completed_daily on Dec 25 & Dec 26
    await client.post(
        f"/api/v1/habits/{completed_daily['id']}/sessions",
        json={"local_date": "2026-12-25"},
    )
    await client.post(
        f"/api/v1/habits/{completed_daily['id']}/sessions",
        json={"local_date": "2026-12-26", "notes": "Morning glass"},
    )

    # Log Kettlebell MWF on Friday Dec 25 -> streak 1 on Saturday rest day
    await client.post(
        f"/api/v1/habits/{rest_day_weekly['id']}/sessions",
        json={"local_date": "2026-12-25"},
    )

    # Partial progress on pending_daily (12 / 20 pages)
    await client.post(
        f"/api/v1/habits/{pending_daily['id']}/sessions",
        json={"local_date": "2026-12-26", "quantity": 12},
    )

    response = await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-26"})
    assert response.status_code == 200
    body = response.json()

    assert body["summary"] == {
        "total_active_habits": 3,
        "scheduled_today_count": 2,
        "completed_today_count": 1,
        "today_workout_minutes": 0,
    }

    # Ordering: scheduled+pending -> scheduled+completed -> rest day
    ordered_names = [item["habit"]["name"] for item in body["today_habits"]]
    assert ordered_names == ["Reading", "Hydration", "Kettlebell MWF"]

    reading_item, hydration_item, kb_item = body["today_habits"]
    assert reading_item["is_scheduled_today"] is True
    assert reading_item["completed_today"] is False
    assert reading_item["today_session_count"] == 1
    assert reading_item["today_quantity_total"] == 12.0
    assert reading_item["latest_session"]["quantity"] == 12.0

    assert hydration_item["is_scheduled_today"] is True
    assert hydration_item["completed_today"] is True
    assert hydration_item["habit"]["streak"]["current_streak"] == 2
    assert hydration_item["latest_session"]["notes"] == "Morning glass"

    assert kb_item["is_scheduled_today"] is False
    assert kb_item["completed_today"] is False
    assert kb_item["habit"]["streak"]["current_streak"] == 1

    assert len(body["recent_sessions"]) == 4


async def test_dashboard_is_isolated_by_actor_id(app: FastAPI, client: AsyncClient) -> None:
    habit = (await client.post("/api/v1/habits", json={"name": "Private Habit"})).json()
    await client.post(
        f"/api/v1/habits/{habit['id']}/sessions",
        json={"local_date": "2026-12-26"},
    )

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="another-actor",
        auth_mode="authenticated",
    )
    try:
        response = await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-26"})
        assert response.status_code == 200
        body = response.json()
        assert body["summary"]["total_active_habits"] == 0
        assert body["today_habits"] == []
        assert body["recent_sessions"] == []
    finally:
        app.dependency_overrides.clear()
