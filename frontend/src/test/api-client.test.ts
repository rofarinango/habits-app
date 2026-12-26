import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createApiClient,
  fetchHealth,
  type HealthResponse,
  resolveApiBaseUrl,
} from "../api/client";
import type { paths } from "../api/schema";

type OpenApiHealth200 =
  paths["/api/v1/health"]["get"]["responses"][200]["content"]["application/json"];

describe("API client", () => {
  it("normalizes base URL values cleanly", () => {
    expect(resolveApiBaseUrl("")).toBe("");
    expect(resolveApiBaseUrl("http://localhost:8000/")).toBe("http://localhost:8000");
    expect(resolveApiBaseUrl("  https://api.example.com/// ")).toBe("https://api.example.com");
  });

  it("calls GET /api/v1/health through openapi-fetch and returns typed HealthResponse", async () => {
    const expectedPayload: OpenApiHealth200 = {
      status: "ok",
      version: "0.1.0",
      environment: "test",
      database: "ok",
      timestamp: "2026-12-26T12:00:00Z",
    };

    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const request = input instanceof Request ? input : new Request(input);
      expect(request.method).toBe("GET");
      expect(request.url).toBe("http://localhost:8000/api/v1/health");
      return new Response(JSON.stringify(expectedPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const client = createApiClient({
      baseUrl: "http://localhost:8000/",
      fetch: mockFetch,
    });

    const result: HealthResponse = await fetchHealth(client);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result).toEqual(expectedPayload);
  });

  it("surfaces a structured ApiError on 503 degraded responses", async () => {
    const degradedPayload = {
      status: "degraded",
      version: "0.1.0",
      environment: "test",
      database: "error",
      timestamp: "2026-12-26T12:00:00Z",
    };

    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify(degradedPayload), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    });

    const client = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: mockFetch,
    });

    await expect(fetchHealth(client)).rejects.toMatchObject({
      name: "ApiError",
      status: 503,
      details: degradedPayload,
    });

    try {
      await fetchHealth(client);
    } catch (caught) {
      expect(caught).toBeInstanceOf(ApiError);
    }
  });

  it("surfaces a structured ApiError on unexpected non-2xx responses", async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ detail: "Internal Server Error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    });

    const client = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: mockFetch,
    });

    await expect(fetchHealth(client)).rejects.toMatchObject({
      name: "ApiError",
      status: 500,
      message: "Health check failed with HTTP 500.",
    });
  });
});
