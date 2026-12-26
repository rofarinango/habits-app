import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./schema";

export type ApiClient = Client<paths>;

export type HealthResponse =
  paths["/api/v1/health"]["get"]["responses"][200]["content"]["application/json"];

export type DegradedHealthResponse =
  paths["/api/v1/health"]["get"]["responses"][503]["content"]["application/json"];

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function resolveApiBaseUrl(rawBaseUrl?: string): string {
  const configured = rawBaseUrl ?? import.meta.env.VITE_API_BASE_URL ?? "";
  return configured.trim().replace(/\/+$/, "");
}

export function createApiClient(options?: {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}): ApiClient {
  return createClient<paths>({
    baseUrl: resolveApiBaseUrl(options?.baseUrl),
    fetch: options?.fetch,
  });
}

export const apiClient: ApiClient = createApiClient();

export async function fetchHealth(client: ApiClient = apiClient): Promise<HealthResponse> {
  const { data, error, response } = await client.GET("/api/v1/health");

  if (!response.ok || error !== undefined || data === undefined) {
    const status = response.status;
    const message =
      status === 503
        ? "Backend service is degraded (HTTP 503)."
        : `Health check failed with HTTP ${status}.`;
    throw new ApiError(message, status, error);
  }

  return data;
}
