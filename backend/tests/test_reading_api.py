import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context


async def _create_reading_habit(client: AsyncClient, name: str = "Daily Reading") -> str:
    resp = await client.post(
        "/api/v1/habits",
        json={"name": name, "domain": "reading", "frequency_type": "daily"},
    )
    assert resp.status_code == 201
    return str(resp.json()["id"])


async def _create_book(
    client: AsyncClient,
    habit_id: str,
    *,
    title: str = "Deep Work",
    author: str = "Cal Newport",
    status: str = "queue",
    total_pages: int | None = 300,
    total_chapters: int | None = 10,
) -> dict[str, object]:
    resp = await client.post(
        "/api/v1/books",
        json={
            "habit_id": habit_id,
            "title": title,
            "author": author,
            "status": status,
            "total_pages": total_pages,
            "total_chapters": total_chapters,
        },
    )
    assert resp.status_code == 201
    return dict(resp.json())


async def test_log_reading_sessions_auto_promotes_updates_streak_dashboard_and_completes(
    client: AsyncClient,
) -> None:
    habit_id = await _create_reading_habit(client)
    book = await _create_book(client, habit_id)
    book_id = str(book["id"])

    # Session 1: 45 pages on queued book -> auto-promotes to currently_reading & streak=1
    s1_resp = await client.post(
        f"/api/v1/books/{book_id}/sessions",
        params={"as_of_date": "2026-12-25"},
        json={
            "quantity": 45,
            "unit": "pages",
            "local_date": "2026-12-25",
            "notes": "  Great focus  ",
        },
    )
    assert s1_resp.status_code == 201
    s1 = s1_resp.json()

    assert s1["book"]["status"] == "currently_reading"
    assert s1["book"]["started_at"] is not None
    assert s1["book"]["completed_at"] is None
    assert s1["book"]["progress"] == {
        "pages_read": 45,
        "chapters_read": 0,
        "sessions_count": 1,
        "last_read_date": "2026-12-25",
        "percent_complete": 15.0,
    }
    assert s1["session"]["quantity"] == 45.0
    assert s1["session"]["unit"] == "pages"
    assert s1["session"]["notes"] == "Great focus"
    assert s1["session"]["payload_json"]["kind"] == "reading_session"
    assert s1["streak"]["current_streak"] == 1
    assert s1["streak"]["completed_today"] is True

    # Dashboard includes active book under active_books and completed_today on habit
    dash_1 = (await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-25"})).json()
    assert len(dash_1["active_books"]) == 1
    assert dash_1["active_books"][0]["id"] == book_id
    assert dash_1["active_books"][0]["progress"]["pages_read"] == 45
    assert dash_1["today_habits"][0]["completed_today"] is True

    # Unified /api/v1/sessions includes the immutable reading log
    sessions = (await client.get("/api/v1/sessions")).json()
    assert sessions["total"] == 1
    assert sessions["items"][0]["id"] == s1["session"]["id"]

    # Session 2: 2 chapters with mark_completed=True -> streak=2, completed, leaves active_books
    s2_resp = await client.post(
        f"/api/v1/books/{book_id}/sessions",
        params={"as_of_date": "2026-12-26"},
        json={
            "quantity": 2,
            "unit": "chapters",
            "local_date": "2026-12-26",
            "notes": "Finished strong",
            "mark_completed": True,
        },
    )
    assert s2_resp.status_code == 201
    s2 = s2_resp.json()
    assert s2["book"]["status"] == "completed"
    assert s2["book"]["completed_at"] is not None
    assert s2["book"]["progress"]["pages_read"] == 45
    assert s2["book"]["progress"]["chapters_read"] == 2
    assert s2["book"]["progress"]["sessions_count"] == 2
    assert s2["streak"]["current_streak"] == 2

    dash_2 = (await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-26"})).json()
    assert dash_2["active_books"] == []

    # Rename book AFTER logging -> reading history preserves title/author snapshot
    await client.patch(f"/api/v1/books/{book_id}", json={"title": "Deep Work Revised"})

    history = (await client.get("/api/v1/reading/history")).json()
    assert history["total_sessions"] == 2
    assert history["total_pages_read"] == 45
    assert history["total_chapters_read"] == 2
    assert history["books_completed"] == 1
    assert history["books_currently_reading"] == 0
    assert history["books_in_queue"] == 0
    assert [item["session_id"] for item in history["items"]] == [
        s2["session"]["id"],
        s1["session"]["id"],
    ]
    assert all(item["book_title"] == "Deep Work" for item in history["items"])


async def test_reading_history_filters_and_excludes_non_reading_logs(
    client: AsyncClient,
) -> None:
    habit_id = await _create_reading_habit(client)
    generic_habit = (
        await client.post("/api/v1/habits", json={"name": "Mobility", "domain": "generic"})
    ).json()
    await client.post(
        f"/api/v1/habits/{generic_habit['id']}/sessions",
        json={"local_date": "2026-12-26", "quantity": 15, "unit": "min"},
    )

    book_a = await _create_book(client, habit_id, title="Book A")
    book_b = await _create_book(client, habit_id, title="Book B")

    await client.post(
        f"/api/v1/books/{book_a['id']}/sessions",
        json={"quantity": 20, "unit": "pages", "local_date": "2026-12-24"},
    )
    await client.post(
        f"/api/v1/books/{book_b['id']}/sessions",
        json={"quantity": 3, "unit": "chapters", "local_date": "2026-12-26"},
    )

    all_hist = (await client.get("/api/v1/reading/history")).json()
    assert all_hist["total_sessions"] == 2
    assert all_hist["total_pages_read"] == 20
    assert all_hist["total_chapters_read"] == 3

    only_a = (
        await client.get("/api/v1/reading/history", params={"book_id": str(book_a["id"])})
    ).json()
    assert only_a["total_sessions"] == 1
    assert only_a["items"][0]["book_title"] == "Book A"

    date_range = (
        await client.get(
            "/api/v1/reading/history",
            params={"from_date": "2026-12-26", "to_date": "2026-12-26"},
        )
    ).json()
    assert date_range["total_sessions"] == 1
    assert date_range["items"][0]["book_title"] == "Book B"


async def test_reading_session_blocks_archived_or_completed_book_and_validates_payload(
    client: AsyncClient,
) -> None:
    habit_id = await _create_reading_habit(client)
    book = await _create_book(client, habit_id)
    book_id = str(book["id"])

    # Archived book -> 409
    await client.post(f"/api/v1/books/{book_id}/archive")
    assert (
        await client.post(f"/api/v1/books/{book_id}/sessions", json={"quantity": 10})
    ).status_code == 409

    # Restore book, mark completed -> 409 until reopened
    await client.post(f"/api/v1/books/{book_id}/restore")
    await client.post(f"/api/v1/books/{book_id}/status", json={"status": "completed"})
    assert (
        await client.post(f"/api/v1/books/{book_id}/sessions", json={"quantity": 10})
    ).status_code == 409

    # Reopen book, archive parent habit -> 409
    await client.post(f"/api/v1/books/{book_id}/status", json={"status": "currently_reading"})
    await client.post(f"/api/v1/habits/{habit_id}/archive")
    assert (
        await client.post(f"/api/v1/books/{book_id}/sessions", json={"quantity": 10})
    ).status_code == 409

    # Restore habit and test 422 payload validations
    await client.post(f"/api/v1/habits/{habit_id}/restore")
    for bad_payload in [
        {"quantity": 0, "unit": "pages"},
        {"quantity": -5, "unit": "pages"},
        {"quantity": 10, "unit": "minutes"},
        {"quantity": 10, "unit": "pages", "actor_id": "spoof"},
    ]:
        resp = await client.post(f"/api/v1/books/{book_id}/sessions", json=bad_payload)
        assert resp.status_code == 422


@pytest.mark.parametrize("method", ["PUT", "PATCH", "DELETE"])
async def test_reading_session_and_history_endpoints_enforce_immutability(
    client: AsyncClient,
    method: str,
) -> None:
    habit_id = await _create_reading_habit(client)
    book = await _create_book(client, habit_id)

    assert (await client.request(method, f"/api/v1/books/{book['id']}/sessions")).status_code == 405
    assert (await client.request(method, "/api/v1/reading/history")).status_code == 405


async def test_reading_endpoints_enforce_actor_id_isolation(
    app: FastAPI,
    client: AsyncClient,
) -> None:
    habit_id = await _create_reading_habit(client)
    book = await _create_book(client, habit_id)
    book_id = str(book["id"])

    logged = await client.post(
        f"/api/v1/books/{book_id}/sessions",
        json={"quantity": 25, "unit": "pages", "local_date": "2026-12-26"},
    )
    assert logged.status_code == 201

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        assert (
            await client.post(f"/api/v1/books/{book_id}/sessions", json={"quantity": 10})
        ).status_code == 404

        hist = (await client.get("/api/v1/reading/history")).json()
        assert hist["total_sessions"] == 0
        assert hist["total_pages_read"] == 0
        assert hist["books_currently_reading"] == 0
        assert hist["items"] == []

        dash = (await client.get("/api/v1/dashboard", params={"as_of_date": "2026-12-26"})).json()
        assert dash["active_books"] == []
    finally:
        app.dependency_overrides.clear()
