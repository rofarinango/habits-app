from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context


async def test_append_session_log_recomputes_streak_and_respects_target_value(
    client: AsyncClient,
) -> None:
    habit = (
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
    habit_id = habit["id"]

    # First log on Dec 25 meets full target -> streak 1
    first = await client.post(
        f"/api/v1/habits/{habit_id}/sessions",
        json={
            "local_date": "2026-12-25",
            "quantity": 25,
            "notes": "Finished chapter 1",
            "payload_json": {"chapters": 1},
        },
    )
    assert first.status_code == 201
    first_body = first.json()
    assert first_body["session"]["habit_id"] == habit_id
    assert first_body["session"]["habit_name"] == "Daily Reading"
    assert first_body["session"]["habit_domain"] == "reading"
    assert first_body["session"]["unit"] == "pages"
    assert first_body["session"]["notes"] == "Finished chapter 1"
    assert first_body["session"]["payload_json"] == {"chapters": 1}
    assert first_body["streak"]["current_streak"] == 1
    assert first_body["streak"]["completed_today"] is True

    # Partial log on Dec 26 (10 / 20 pages) -> still alive at 1, not yet completed today
    partial = await client.post(
        f"/api/v1/habits/{habit_id}/sessions",
        json={"local_date": "2026-12-26", "quantity": 10},
    )
    assert partial.status_code == 201
    assert partial.json()["streak"]["current_streak"] == 1
    assert partial.json()["streak"]["completed_today"] is False
    assert partial.json()["streak"]["total_sessions"] == 2

    # Second log on Dec 26 (10 more pages -> 20 / 20) -> streak increments to 2
    completed = await client.post(
        f"/api/v1/habits/{habit_id}/sessions",
        json={"local_date": "2026-12-26", "quantity": 10},
    )
    assert completed.status_code == 201
    assert completed.json()["streak"]["current_streak"] == 2
    assert completed.json()["streak"]["longest_streak"] == 2
    assert completed.json()["streak"]["completed_today"] is True
    assert completed.json()["streak"]["total_sessions"] == 3


async def test_session_log_immutability_and_archived_habit_conflict(
    client: AsyncClient,
) -> None:
    habit = (await client.post("/api/v1/habits", json={"name": "Mobility"})).json()
    habit_id = habit["id"]

    logged = await client.post(
        f"/api/v1/habits/{habit_id}/sessions",
        json={"local_date": "2026-12-26", "notes": "Done"},
    )
    assert logged.status_code == 201

    # Zero mutation/deletion HTTP verbs exposed for Session/Log endpoints
    assert (await client.patch("/api/v1/sessions", json={})).status_code == 405
    assert (await client.delete("/api/v1/sessions")).status_code == 405
    assert (await client.patch(f"/api/v1/habits/{habit_id}/sessions", json={})).status_code == 405
    assert (await client.delete(f"/api/v1/habits/{habit_id}/sessions")).status_code == 405

    # Archive habit -> appending new session returns 409 Conflict
    assert (await client.post(f"/api/v1/habits/{habit_id}/archive")).status_code == 200
    conflict = await client.post(
        f"/api/v1/habits/{habit_id}/sessions",
        json={"local_date": "2026-12-27"},
    )
    assert conflict.status_code == 409

    # Historical sessions remain readable even after archiving
    history = await client.get("/api/v1/sessions")
    assert history.status_code == 200
    assert history.json()["total"] == 1
    assert history.json()["items"][0]["habit_is_archived"] is True


async def test_session_history_ordering_filters_and_actor_isolation(
    app: FastAPI,
    client: AsyncClient,
) -> None:
    habit_a = (await client.post("/api/v1/habits", json={"name": "Habit A"})).json()
    habit_b = (await client.post("/api/v1/habits", json={"name": "Habit B"})).json()

    await client.post(
        f"/api/v1/habits/{habit_a['id']}/sessions",
        json={"local_date": "2026-12-20", "notes": "Oldest"},
    )
    await client.post(
        f"/api/v1/habits/{habit_b['id']}/sessions",
        json={"local_date": "2026-12-24", "notes": "Middle"},
    )
    await client.post(
        f"/api/v1/habits/{habit_a['id']}/sessions",
        json={"local_date": "2026-12-26", "notes": "Newest"},
    )

    all_sessions = (await client.get("/api/v1/sessions")).json()
    assert all_sessions["total"] == 3
    assert [s["local_date"] for s in all_sessions["items"]] == [
        "2026-12-26",
        "2026-12-24",
        "2026-12-20",
    ]

    # Filter by habit_id
    by_habit = (await client.get("/api/v1/sessions", params={"habit_id": habit_a["id"]})).json()
    assert by_habit["total"] == 2
    assert all(item["habit_id"] == habit_a["id"] for item in by_habit["items"])

    # Filter by date range and pagination
    by_range = (
        await client.get(
            "/api/v1/sessions",
            params={"from_date": "2026-12-21", "to_date": "2026-12-25", "limit": 1, "offset": 0},
        )
    ).json()
    assert by_range["total"] == 1
    assert by_range["items"][0]["notes"] == "Middle"

    # Habit-scoped endpoint
    habit_b_sessions = (await client.get(f"/api/v1/habits/{habit_b['id']}/sessions")).json()
    assert habit_b_sessions["total"] == 1
    assert habit_b_sessions["items"][0]["notes"] == "Middle"

    # Foreign actor isolation
    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="other-actor",
        auth_mode="authenticated",
    )
    try:
        assert (await client.get("/api/v1/sessions")).json()["total"] == 0
        assert (
            await client.post(
                f"/api/v1/habits/{habit_a['id']}/sessions",
                json={"local_date": "2026-12-26"},
            )
        ).status_code == 404
        assert (await client.get(f"/api/v1/habits/{habit_a['id']}/sessions")).status_code == 404
    finally:
        app.dependency_overrides.clear()
