import createClient, { type Client } from "openapi-fetch";
import type { components, paths } from "./schema";

export type ApiClient = Client<paths>;

export type HealthResponse =
  paths["/api/v1/health"]["get"]["responses"][200]["content"]["application/json"];
export type DegradedHealthResponse =
  paths["/api/v1/health"]["get"]["responses"][503]["content"]["application/json"];

export type HabitDomain = components["schemas"]["HabitResponse"]["domain"];
export type FrequencyType = components["schemas"]["HabitResponse"]["frequency_type"];
export type StreakSummary = components["schemas"]["StreakSummaryResponse"];
export type HabitCreate = components["schemas"]["HabitCreate"];
export type HabitUpdate = components["schemas"]["HabitUpdate"];
export type Habit = components["schemas"]["HabitResponse"];
export type HabitListResponse = components["schemas"]["HabitListResponse"];
export type SessionLogCreate = components["schemas"]["SessionLogCreate"];
export type SessionLog = components["schemas"]["SessionLogResponse"];
export type SessionLogCreatedResponse = components["schemas"]["SessionLogCreatedResponse"];
export type SessionLogListResponse = components["schemas"]["SessionLogListResponse"];
export type DashboardSummary = components["schemas"]["DashboardSummary"];
export type DashboardHabitItem = components["schemas"]["DashboardHabitItem"];
export type DashboardResponse = components["schemas"]["DashboardResponse"];

export interface FetchDashboardParams {
  as_of_date?: string;
}

export interface FetchHabitsParams {
  include_archived?: boolean;
  domain?: HabitDomain;
  as_of_date?: string;
}

export interface FetchSessionsParams {
  habit_id?: string;
  from_date?: string;
  to_date?: string;
  limit?: number;
  offset?: number;
}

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

function extractErrorDetail(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("detail" in error)) {
    return null;
  }
  const detail = (error as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim().length > 0) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (typeof first === "object" && first !== null && "msg" in first) {
      const msg = (first as { msg?: unknown }).msg;
      if (typeof msg === "string" && msg.trim().length > 0) {
        return msg.trim();
      }
    }
  }
  return null;
}

function assertOk<T>(
  result: { data?: T; error?: unknown; response: Response },
  fallbackLabel: string,
): T {
  const { data, error, response } = result;
  if (!response.ok || error !== undefined || data === undefined) {
    const detail = extractErrorDetail(error);
    const message = detail ?? `${fallbackLabel} failed with HTTP ${response.status}.`;
    throw new ApiError(message, response.status, error);
  }
  return data;
}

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

export async function fetchDashboard(
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<DashboardResponse> {
  const result = await client.GET("/api/v1/dashboard", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch dashboard");
}

export async function fetchHabits(
  params?: FetchHabitsParams,
  client: ApiClient = apiClient,
): Promise<HabitListResponse> {
  const result = await client.GET("/api/v1/habits", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch habits");
}

export async function createHabit(
  body: HabitCreate,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<Habit> {
  const result = await client.POST("/api/v1/habits", {
    body,
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Create habit");
}

export async function updateHabit(
  habitId: string,
  body: HabitUpdate,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<Habit> {
  const result = await client.PATCH("/api/v1/habits/{habit_id}", {
    params: {
      path: { habit_id: habitId },
      query: params,
    },
    body,
  });
  return assertOk(result, "Update habit");
}

export async function archiveHabit(
  habitId: string,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<Habit> {
  const result = await client.POST("/api/v1/habits/{habit_id}/archive", {
    params: {
      path: { habit_id: habitId },
      query: params,
    },
  });
  return assertOk(result, "Archive habit");
}

export async function restoreHabit(
  habitId: string,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<Habit> {
  const result = await client.POST("/api/v1/habits/{habit_id}/restore", {
    params: {
      path: { habit_id: habitId },
      query: params,
    },
  });
  return assertOk(result, "Restore habit");
}

export async function logSession(
  habitId: string,
  body: SessionLogCreate,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<SessionLogCreatedResponse> {
  const result = await client.POST("/api/v1/habits/{habit_id}/sessions", {
    params: {
      path: { habit_id: habitId },
      query: params,
    },
    body,
  });
  return assertOk(result, "Log session");
}

export async function fetchSessions(
  params?: FetchSessionsParams,
  client: ApiClient = apiClient,
): Promise<SessionLogListResponse> {
  const result = await client.GET("/api/v1/sessions", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch sessions");
}
