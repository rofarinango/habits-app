from fastapi import FastAPI
from httpx import AsyncClient

from app.api.v1.health import HealthResponse
from app.core.config import Settings
from app.core.context import RequestContext, get_request_context


async def test_health_endpoint_returns_200_and_valid_schema(
    client: AsyncClient,
    test_settings: Settings,
) -> None:
    response = await client.get("/api/v1/health")

    assert response.status_code == 200
    payload = HealthResponse.model_validate(response.json())
    assert payload.status == "ok"
    assert payload.version == test_settings.app_version
    assert payload.environment == "test"
    assert payload.database == "not_configured"
    assert payload.timestamp.tzinfo is not None


async def test_request_context_default_and_override(
    app: FastAPI,
    client: AsyncClient,
    test_settings: Settings,
) -> None:
    default_ctx = get_request_context(settings=test_settings)
    assert default_ctx == RequestContext(
        actor_id=test_settings.default_actor_id,
        auth_mode="single_user",
    )

    observed_contexts: list[RequestContext] = []

    def override_request_context() -> RequestContext:
        ctx = RequestContext(actor_id="override-user-42", auth_mode="authenticated")
        observed_contexts.append(ctx)
        return ctx

    app.dependency_overrides[get_request_context] = override_request_context
    try:
        response = await client.get("/api/v1/health")
    finally:
        app.dependency_overrides.pop(get_request_context, None)

    assert response.status_code == 200
    assert observed_contexts == [
        RequestContext(actor_id="override-user-42", auth_mode="authenticated")
    ]


async def test_openapi_schema_exposes_health_endpoint_and_model(
    client: AsyncClient,
) -> None:
    response = await client.get("/openapi.json")

    assert response.status_code == 200
    schema = response.json()
    assert "/api/v1/health" in schema["paths"]
    assert "get" in schema["paths"]["/api/v1/health"]

    health_schema = schema["components"]["schemas"]["HealthResponse"]
    assert set(health_schema["required"]) == {
        "status",
        "version",
        "environment",
        "database",
        "timestamp",
    }


async def test_cors_allows_local_vite_origin(client: AsyncClient) -> None:
    origin = "http://localhost:5173"
    response = await client.get("/api/v1/health", headers={"Origin": origin})

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == origin
