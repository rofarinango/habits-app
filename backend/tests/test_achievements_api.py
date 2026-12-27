import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.core.config import Settings
from app.core.context import RequestContext, get_request_context
from app.db.session import get_session_factory
from app.models import AchievementUnlock
from app.services.kettlebell import from_kg, round_metric


async def test_list_achievements_filters_and_display_unit_conversion(
    client: AsyncClient,
) -> None:
    resp = await client.get("/api/v1/achievements")
    assert resp.status_code == 200
    body = resp.json()
    assert body["display_unit"] == "kg"
    assert body["total_count"] == 14
    assert body["unlocked_count"] == 0
    assert body["in_progress_count"] == 0
    assert body["locked_count"] == 14
    assert len(body["items"]) == 14

    # Category filter preserves catalog-wide summary counts
    streak_resp = await client.get("/api/v1/achievements", params={"category": "streak"})
    assert streak_resp.status_code == 200
    streak_body = streak_resp.json()
    assert streak_body["total_count"] == 14
    assert len(streak_body["items"]) == 4
    assert all(item["category"] == "streak" for item in streak_body["items"])

    # Status filter
    unlocked_only = (await client.get("/api/v1/achievements", params={"status": "unlocked"})).json()
    assert unlocked_only["items"] == []

    # Display unit conversion to lb for Kettlebell volume achievements
    lb_volume = (
        await client.get(
            "/api/v1/achievements",
            params={"category": "volume", "display_unit": "lb"},
        )
    ).json()
    assert lb_volume["display_unit"] == "lb"
    by_key = {item["key"]: item for item in lb_volume["items"]}
    assert by_key["kb_volume_500kg"]["unit"] == "lb"
    assert by_key["kb_volume_500kg"]["target_value"] == round_metric(from_kg(500.0, "lb"))
    assert by_key["reading_pages_100"]["unit"] == "pages"

    # Invalid query parameters -> 422
    assert (
        await client.get("/api/v1/achievements", params={"category": "invalid"})
    ).status_code == (422)
    assert (await client.get("/api/v1/achievements", params={"status": "invalid"})).status_code == (
        422
    )
    assert (
        await client.get("/api/v1/achievements", params={"display_unit": "stones"})
    ).status_code == 422


@pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
async def test_achievements_endpoint_disallows_manual_unlocks_and_mutations(
    client: AsyncClient,
    method: str,
) -> None:
    resp = await client.request(method, "/api/v1/achievements")
    assert resp.status_code == 405


async def test_achievements_endpoint_enforces_actor_id_isolation(
    app: FastAPI,
    client: AsyncClient,
    test_settings: Settings,
) -> None:
    session_local = get_session_factory(test_settings.database_url)
    with session_local() as db:
        db.add(AchievementUnlock(actor_id="local-single-user", achievement_key="first_session"))
        db.commit()

    own_resp = (await client.get("/api/v1/achievements")).json()
    assert own_resp["unlocked_count"] == 1

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        other_resp = (await client.get("/api/v1/achievements")).json()
        assert other_resp["unlocked_count"] == 0
        assert other_resp["locked_count"] == 14
    finally:
        app.dependency_overrides.clear()
