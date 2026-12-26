import pytest
from fastapi import FastAPI
from httpx import AsyncClient

from app.core.context import RequestContext, get_request_context


async def _create_kb_habit(client: AsyncClient, name: str = "Kettlebell Training") -> str:
    resp = await client.post(
        "/api/v1/habits",
        json={"name": name, "domain": "kettlebell", "frequency_type": "daily"},
    )
    assert resp.status_code == 201
    return str(resp.json()["id"])


async def test_create_list_detail_update_reorder_archive_and_restore_routine(
    client: AsyncClient,
) -> None:
    habit_id = await _create_kb_habit(client)

    created_resp = await client.post(
        "/api/v1/routines",
        json={
            "habit_id": habit_id,
            "name": "  Simple & Sinister  ",
            "description": "Swings and get-ups",
            "default_weight_unit": "kg",
            "exercises": [
                {
                    "name": "Two-Hand Swings",
                    "target_sets": 10,
                    "target_reps": 10,
                    "target_weight": 24,
                    "weight_unit": "kg",
                    "notes": "Crisp hinge",
                },
                {
                    "name": "Turkish Get-Up",
                    "target_sets": 5,
                    "target_reps": 1,
                    "target_weight": 35,
                    "weight_unit": "lb",
                },
            ],
        },
    )
    assert created_resp.status_code == 201
    created = created_resp.json()
    routine_id = created["id"]
    assert created["name"] == "Simple & Sinister"
    assert created["habit_name"] == "Kettlebell Training"
    assert created["default_weight_unit"] == "kg"
    assert created["total_completions"] == 0
    assert created["last_completed_date"] is None
    assert created["previous_session"] is None
    assert [(e["position"], e["name"], e["weight_unit"]) for e in created["exercises"]] == [
        (0, "Two-Hand Swings", "kg"),
        (1, "Turkish Get-Up", "lb"),
    ]

    list_resp = await client.get("/api/v1/routines", params={"habit_id": habit_id})
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1

    # Reorder & update exercises cleanly
    patched_resp = await client.patch(
        f"/api/v1/routines/{routine_id}",
        json={
            "name": "S&S Reversed",
            "default_weight_unit": "lb",
            "exercises": [
                {
                    "name": "Turkish Get-Up",
                    "target_sets": 5,
                    "target_reps": 1,
                    "target_weight": 35,
                    "weight_unit": "lb",
                },
                {
                    "name": "One-Arm Swings",
                    "target_sets": 10,
                    "target_reps": 10,
                    "target_weight": 53,
                    "weight_unit": "lb",
                },
            ],
        },
    )
    assert patched_resp.status_code == 200
    patched = patched_resp.json()
    assert patched["name"] == "S&S Reversed"
    assert patched["default_weight_unit"] == "lb"
    assert [(e["position"], e["name"]) for e in patched["exercises"]] == [
        (0, "Turkish Get-Up"),
        (1, "One-Arm Swings"),
    ]

    # Archive & restore lifecycle
    archived = await client.post(f"/api/v1/routines/{routine_id}/archive")
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True
    assert (await client.get("/api/v1/routines")).json()["total"] == 0
    all_resp = await client.get("/api/v1/routines", params={"include_archived": "true"})
    assert all_resp.json()["total"] == 1

    restored = await client.post(f"/api/v1/routines/{routine_id}/restore")
    assert restored.status_code == 200
    assert restored.json()["is_archived"] is False
    assert (await client.get("/api/v1/routines")).json()["total"] == 1


@pytest.mark.parametrize(
    "bad_fields",
    [
        {"name": "   "},
        {"exercises": []},
        {
            "exercises": [
                {
                    "name": "Swings",
                    "target_sets": 0,
                    "target_reps": 10,
                    "target_weight": 24,
                    "weight_unit": "kg",
                }
            ]
        },
        {
            "exercises": [
                {
                    "name": "Swings",
                    "target_sets": 5,
                    "target_reps": 0,
                    "target_weight": 24,
                    "weight_unit": "kg",
                }
            ]
        },
        {
            "exercises": [
                {
                    "name": "Swings",
                    "target_sets": 5,
                    "target_reps": 10,
                    "target_weight": -4,
                    "weight_unit": "kg",
                }
            ]
        },
        {
            "exercises": [
                {
                    "name": "Swings",
                    "target_sets": 5,
                    "target_reps": 10,
                    "target_weight": 24,
                    "weight_unit": "stones",
                }
            ]
        },
        {"actor_id": "spoofed"},
    ],
)
async def test_create_routine_rejects_invalid_payloads(
    client: AsyncClient,
    bad_fields: dict[str, object],
) -> None:
    habit_id = await _create_kb_habit(client)
    payload: dict[str, object] = {
        "habit_id": habit_id,
        "name": "Valid Routine",
        "exercises": [
            {
                "name": "Swings",
                "target_sets": 5,
                "target_reps": 10,
                "target_weight": 24,
                "weight_unit": "kg",
            }
        ],
    }
    payload.update(bad_fields)
    resp = await client.post("/api/v1/routines", json=payload)
    assert resp.status_code == 422


async def test_create_routine_validates_parent_habit_domain_and_archive_status(
    client: AsyncClient,
) -> None:
    reading_habit = (
        await client.post("/api/v1/habits", json={"name": "Reading", "domain": "reading"})
    ).json()
    base_exercise = [
        {
            "name": "Swings",
            "target_sets": 5,
            "target_reps": 10,
            "target_weight": 24,
            "weight_unit": "kg",
        }
    ]

    wrong_domain = await client.post(
        "/api/v1/routines",
        json={"habit_id": reading_habit["id"], "name": "Bad Link", "exercises": base_exercise},
    )
    assert wrong_domain.status_code == 422

    missing_habit = await client.post(
        "/api/v1/routines",
        json={"habit_id": "missing-id", "name": "Missing Link", "exercises": base_exercise},
    )
    assert missing_habit.status_code == 404

    kb_id = await _create_kb_habit(client)
    await client.post(f"/api/v1/habits/{kb_id}/archive")
    archived_link = await client.post(
        "/api/v1/routines",
        json={"habit_id": kb_id, "name": "Archived Link", "exercises": base_exercise},
    )
    assert archived_link.status_code == 409


async def test_routine_endpoints_enforce_actor_id_isolation(
    app: FastAPI,
    client: AsyncClient,
) -> None:
    habit_id = await _create_kb_habit(client)
    routine = (
        await client.post(
            "/api/v1/routines",
            json={
                "habit_id": habit_id,
                "name": "Private KB Routine",
                "exercises": [
                    {
                        "name": "Swings",
                        "target_sets": 5,
                        "target_reps": 10,
                        "target_weight": 24,
                        "weight_unit": "kg",
                    }
                ],
            },
        )
    ).json()
    routine_id = routine["id"]

    app.dependency_overrides[get_request_context] = lambda: RequestContext(
        actor_id="actor-b",
        auth_mode="authenticated",
    )
    try:
        assert (await client.get("/api/v1/routines")).json()["total"] == 0
        assert (await client.get(f"/api/v1/routines/{routine_id}")).status_code == 404
        assert (
            await client.patch(f"/api/v1/routines/{routine_id}", json={"name": "Hijack"})
        ).status_code == 404
        assert (await client.post(f"/api/v1/routines/{routine_id}/archive")).status_code == 404
        assert (await client.post(f"/api/v1/routines/{routine_id}/restore")).status_code == 404
    finally:
        app.dependency_overrides.clear()
