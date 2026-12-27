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


async def test_create_list_filter_update_status_archive_and_restore_book(
    client: AsyncClient,
) -> None:
    habit_id = await _create_reading_habit(client)

    created_resp = await client.post(
        "/api/v1/books",
        json={
            "habit_id": habit_id,
            "title": "  Deep Work  ",
            "author": "  Cal Newport  ",
            "total_pages": 300,
            "total_chapters": 10,
            "notes": "Focus principles",
        },
    )
    assert created_resp.status_code == 201
    book = created_resp.json()
    book_id = book["id"]
    assert book["title"] == "Deep Work"
    assert book["author"] == "Cal Newport"
    assert book["habit_name"] == "Daily Reading"
    assert book["status"] == "queue"
    assert book["started_at"] is None
    assert book["completed_at"] is None
    assert book["progress"] == {
        "pages_read": 0,
        "chapters_read": 0,
        "sessions_count": 0,
        "last_read_date": None,
        "percent_complete": 0.0,
    }

    # Filter by status=queue
    queue_list = (await client.get("/api/v1/books", params={"status": "queue"})).json()
    assert queue_list["total"] == 1
    assert (await client.get("/api/v1/books", params={"status": "completed"})).json()["total"] == 0

    # Transition queue -> currently_reading -> completed -> currently_reading (reopen)
    started = (
        await client.post(f"/api/v1/books/{book_id}/status", json={"status": "currently_reading"})
    ).json()
    assert started["status"] == "currently_reading"
    assert started["started_at"] is not None
    assert started["completed_at"] is None
    first_started_at = started["started_at"]

    completed = (
        await client.post(f"/api/v1/books/{book_id}/status", json={"status": "completed"})
    ).json()
    assert completed["status"] == "completed"
    assert completed["started_at"] == first_started_at
    assert completed["completed_at"] is not None

    reopened = (
        await client.post(f"/api/v1/books/{book_id}/status", json={"status": "currently_reading"})
    ).json()
    assert reopened["status"] == "currently_reading"
    assert reopened["started_at"] == first_started_at
    assert reopened["completed_at"] is None

    # Partial update metadata
    patched = (
        await client.patch(
            f"/api/v1/books/{book_id}",
            json={"title": "Deep Work (Updated)", "total_pages": 320},
        )
    ).json()
    assert patched["title"] == "Deep Work (Updated)"
    assert patched["total_pages"] == 320

    # Archive & restore
    archived = await client.post(f"/api/v1/books/{book_id}/archive")
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True
    assert (await client.get("/api/v1/books")).json()["total"] == 0
    assert (await client.get("/api/v1/books", params={"include_archived": "true"})).json()[
        "total"
    ] == 1

    restored = await client.post(f"/api/v1/books/{book_id}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
    assert (await client.get("/api/v1/books")).json()["total"] == 1


@pytest.mark.parametrize(
    "bad_fields",
    [
        {"title": "   "},
        {"author": "   "},
        {"status": "abandoned"},
        {"total_pages": 0},
        {"total_chapters": -2},
        {"actor_id": "spoofed"},
    ],
)
async def test_create_book_rejects_invalid_payloads(
    client: AsyncClient,
    bad_fields: dict[str, object],
) -> None:
    habit_id = await _create_reading_habit(client)
    payload: dict[str, object] = {
        "habit_id": habit_id,
        "title": "Valid Book",
        "author": "Valid Author",
    }
    payload.update(bad_fields)
    resp = await client.post("/api/v1/books", json=payload)
    assert resp.status_code == 422


async def test_create_book_validates_parent_habit_domain_and_archive_status(
    client: AsyncClient,
) -> None:
    kb_habit = (
        await client.post("/api/v1/habits", json={"name": "KB", "domain": "kettlebell"})
    ).json()
    wrong_domain = await client.post(
        "/api/v1/books",
        json={"habit_id": kb_habit["id"], "title": "Bad Link", "author": "Author"},
    )
    assert wrong_domain.status_code == 422

    missing_habit = await client.post(
        "/api/v1/books",
        json={"habit_id": "missing-id", "title": "Missing Link", "author": "Author"},
    )
    assert missing_habit.status_code == 404

    reading_id = await _create_reading_habit(client)
    await client.post(f"/api/v1/habits/{reading_id}/archive")
    archived_link = await client.post(
        "/api/v1/books",
        json={"habit_id": reading_id, "title": "Archived Habit Book", "author": "Author"},
    )
    assert archived_link.status_code == 409


async def test_book_endpoints_enforce_actor_id_isolation(
    app: FastAPI,
    client: AsyncClient,
) -> None:
    habit_id = await _create_reading_habit(client)
    book = (
        await client.post(
            "/api/v1/books",
            json={"habit_id": habit_id, "title": "Private Book", "author": "Author"},
        )
    ).json()
    book_id = book["id"]

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        assert (await client.get("/api/v1/books")).json()["total"] == 0
        assert (await client.get(f"/api/v1/books/{book_id}")).status_code == 404
        assert (
            await client.patch(f"/api/v1/books/{book_id}", json={"title": "Hijack"})
        ).status_code == 404
        assert (
            await client.post(f"/api/v1/books/{book_id}/status", json={"status": "completed"})
        ).status_code == 404
        assert (await client.post(f"/api/v1/books/{book_id}/archive")).status_code == 404
        assert (await client.post(f"/api/v1/books/{book_id}/restore")).status_code == 404
    finally:
        app.dependency_overrides.clear()
