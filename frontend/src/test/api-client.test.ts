import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  archiveHabit,
  archiveRoutine,
  completeRoutineSession,
  createApiClient,
  createHabit,
  createRoutine,
  type DashboardResponse,
  fetchDashboard,
  fetchHabits,
  fetchHealth,
  fetchKettlebellHistory,
  fetchRoutine,
  fetchRoutines,
  fetchSessions,
  type Habit,
  type HealthResponse,
  type KettlebellHistoryResponse,
  logSession,
  type RoutineDetail,
  type RoutineSessionCreatedResponse,
  resolveApiBaseUrl,
  restoreHabit,
  restoreRoutine,
  type SessionLogCreatedResponse,
  updateHabit,
  updateRoutine,
} from "../api/client";
import { invalidateHabitDomainQueries, queryKeys } from "../api/queries";
import type { paths } from "../api/schema";
import { getLocalIsoDate } from "../lib/date";

type OpenApiHealth200 =
  paths["/api/v1/health"]["get"]["responses"][200]["content"]["application/json"];

const sampleHabit: Habit = {
  id: "habit-1",
  name: "Morning Mobility",
  description: "15 minutes joint prep",
  domain: "generic",
  frequency_type: "daily",
  target_weekdays: null,
  target_value: 15,
  unit: "min",
  config_json: {},
  is_archived: false,
  created_at: "2026-12-26T08:00:00Z",
  updated_at: "2026-12-26T08:00:00Z",
  streak: {
    current_streak: 1,
    longest_streak: 3,
    completed_today: true,
    total_sessions: 4,
    last_completed_date: "2026-12-26",
  },
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("getLocalIsoDate", () => {
  it("formats local calendar dates with zero-padded month and day", () => {
    expect(getLocalIsoDate(new Date(2026, 0, 5, 23, 55, 0))).toBe("2026-01-05");
    expect(getLocalIsoDate(new Date(2026, 11, 26, 0, 15, 0))).toBe("2026-12-26");
  });
});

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
      return jsonResponse(expectedPayload, 200);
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

    const mockFetch = vi.fn<typeof fetch>(async () => jsonResponse(degradedPayload, 503));
    const client = createApiClient({ baseUrl: "http://localhost:8000", fetch: mockFetch });

    await expect(fetchHealth(client)).rejects.toMatchObject({
      name: "ApiError",
      status: 503,
      details: degradedPayload,
    });
  });

  it("surfaces a structured ApiError on unexpected non-2xx responses", async () => {
    const mockFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ detail: "Internal Server Error" }, 500),
    );
    const client = createApiClient({ baseUrl: "http://localhost:8000", fetch: mockFetch });

    await expect(fetchHealth(client)).rejects.toMatchObject({
      name: "ApiError",
      status: 500,
      message: "Health check failed with HTTP 500.",
    });
  });

  it("serializes query parameters for dashboard, habits, and sessions reads", async () => {
    const dashboardPayload: DashboardResponse = {
      as_of_date: "2026-12-26",
      summary: {
        total_active_habits: 1,
        scheduled_today_count: 1,
        completed_today_count: 1,
      },
      today_habits: [],
      recent_sessions: [],
    };

    const seenUrls: string[] = [];
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const request = input instanceof Request ? input : new Request(input);
      seenUrls.push(`${request.method} ${request.url}`);
      if (request.url.includes("/dashboard")) {
        return jsonResponse(dashboardPayload);
      }
      if (request.url.includes("/habits")) {
        return jsonResponse({ items: [sampleHabit], total: 1 });
      }
      return jsonResponse({ items: [], total: 0 });
    });

    const client = createApiClient({ baseUrl: "http://localhost:8000", fetch: mockFetch });

    const dash = await fetchDashboard({ as_of_date: "2026-12-26" }, client);
    expect(dash.as_of_date).toBe("2026-12-26");

    const habits = await fetchHabits(
      { include_archived: true, domain: "generic", as_of_date: "2026-12-26" },
      client,
    );
    expect(habits.total).toBe(1);

    const sessions = await fetchSessions({ habit_id: "habit-1", limit: 25 }, client);
    expect(sessions.total).toBe(0);

    expect(seenUrls).toEqual([
      "GET http://localhost:8000/api/v1/dashboard?as_of_date=2026-12-26",
      "GET http://localhost:8000/api/v1/habits?include_archived=true&domain=generic&as_of_date=2026-12-26",
      "GET http://localhost:8000/api/v1/sessions?habit_id=habit-1&limit=25",
    ]);
  });

  it("invokes habit mutations and append-only session logging with typed responses", async () => {
    const createdSession: SessionLogCreatedResponse = {
      session: {
        id: "session-1",
        habit_id: "habit-1",
        habit_name: "Morning Mobility",
        habit_domain: "generic",
        habit_is_archived: false,
        logged_at: "2026-12-26T13:00:00Z",
        local_date: "2026-12-26",
        quantity: 15,
        unit: "min",
        notes: "Felt great",
        payload_json: {},
      },
      streak: sampleHabit.streak,
    };

    const calls: string[] = [];
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const request = input instanceof Request ? input : new Request(input);
      calls.push(`${request.method} ${request.url}`);
      if (request.url.endsWith("/sessions?as_of_date=2026-12-26")) {
        return jsonResponse(createdSession, 201);
      }
      if (request.method === "POST" && request.url.includes("/api/v1/habits?")) {
        return jsonResponse(sampleHabit, 201);
      }
      return jsonResponse(sampleHabit, 200);
    });

    const client = createApiClient({ baseUrl: "http://localhost:8000", fetch: mockFetch });

    const created = await createHabit(
      { name: "Morning Mobility", domain: "generic", frequency_type: "daily" },
      { as_of_date: "2026-12-26" },
      client,
    );
    expect(created.id).toBe("habit-1");

    await updateHabit(
      "habit-1",
      { name: "Updated Mobility" },
      { as_of_date: "2026-12-26" },
      client,
    );
    await archiveHabit("habit-1", { as_of_date: "2026-12-26" }, client);
    await restoreHabit("habit-1", { as_of_date: "2026-12-26" }, client);
    const logged = await logSession(
      "habit-1",
      { local_date: "2026-12-26", quantity: 15, notes: "Felt great" },
      { as_of_date: "2026-12-26" },
      client,
    );
    expect(logged.streak.current_streak).toBe(1);

    expect(calls).toEqual([
      "POST http://localhost:8000/api/v1/habits?as_of_date=2026-12-26",
      "PATCH http://localhost:8000/api/v1/habits/habit-1?as_of_date=2026-12-26",
      "POST http://localhost:8000/api/v1/habits/habit-1/archive?as_of_date=2026-12-26",
      "POST http://localhost:8000/api/v1/habits/habit-1/restore?as_of_date=2026-12-26",
      "POST http://localhost:8000/api/v1/habits/habit-1/sessions?as_of_date=2026-12-26",
    ]);
  });

  it("extracts FastAPI detail messages into ApiError on 404, 409, and 422", async () => {
    const conflictFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ detail: "Cannot log a session for archived habit 'habit-1'." }, 409),
    );
    const conflictClient = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: conflictFetch,
    });

    await expect(
      logSession("habit-1", { local_date: "2026-12-26" }, undefined, conflictClient),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      message: "Cannot log a session for archived habit 'habit-1'.",
    });

    const validationFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse({ detail: [{ msg: "name must not be blank." }] }, 422),
    );
    const validationClient = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: validationFetch,
    });

    try {
      await createHabit(
        { name: "", domain: "generic", frequency_type: "daily" },
        undefined,
        validationClient,
      );
      expect.unreachable("Expected ApiError to be thrown");
    } catch (caught) {
      expect(caught).toBeInstanceOf(ApiError);
      expect((caught as ApiError).status).toBe(422);
      expect((caught as ApiError).message).toBe("name must not be blank.");
    }
  });

  it("invalidates dashboard, habits, sessions, routines, and kettlebellHistory caches together", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    await invalidateHabitDomainQueries(queryClient);

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.dashboardAll });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.habitsAll });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.sessionsAll });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.routinesAll });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.kettlebellHistoryAll });
  });

  it("invokes all Routine and Kettlebell API helpers with serialized params and typed responses", async () => {
    const sampleRoutine: RoutineDetail = {
      id: "routine-1",
      habit_id: "habit-kb",
      habit_name: "Kettlebell Practice",
      name: "Simple & Sinister",
      description: "Swings and get-ups",
      default_weight_unit: "kg",
      is_archived: false,
      total_completions: 1,
      last_completed_date: "2026-12-26",
      created_at: "2026-12-26T08:00:00Z",
      updated_at: "2026-12-26T08:00:00Z",
      exercises: [
        {
          id: "ex-1",
          position: 0,
          name: "Two-Hand Swings",
          target_sets: 5,
          target_reps: 10,
          target_weight: 24,
          weight_unit: "kg",
          notes: null,
        },
      ],
      previous_session: null,
    };

    const createdWorkout: RoutineSessionCreatedResponse = {
      session: {
        id: "session-kb-1",
        habit_id: "habit-kb",
        habit_name: "Kettlebell Practice",
        habit_domain: "kettlebell",
        habit_is_archived: false,
        logged_at: "2026-12-26T14:00:00Z",
        local_date: "2026-12-26",
        quantity: 240,
        unit: "kg",
        notes: "Crisp sets",
        payload_json: { kind: "kettlebell_workout", routine_id: "routine-1" },
      },
      workout: {
        session_id: "session-kb-1",
        habit_id: "habit-kb",
        habit_name: "Kettlebell Practice",
        routine_id: "routine-1",
        routine_name: "Simple & Sinister",
        local_date: "2026-12-26",
        logged_at: "2026-12-26T14:00:00Z",
        notes: "Crisp sets",
        total_sets: 1,
        total_reps: 10,
        total_volume_kg: 240,
        total_volume_lb: 529.11,
        display_unit: "kg",
        display_volume: 240,
        exercises: [],
      },
      streak: sampleHabit.streak,
    };

    const sampleHistory: KettlebellHistoryResponse = {
      display_unit: "lb",
      total_sessions: 1,
      total_sets: 1,
      total_reps: 10,
      cumulative_volume: 529.11,
      cumulative_volume_kg: 240,
      cumulative_volume_lb: 529.11,
      trend_points: [
        {
          session_id: "session-kb-1",
          local_date: "2026-12-26",
          routine_id: "routine-1",
          routine_name: "Simple & Sinister",
          session_volume: 529.11,
          cumulative_volume: 529.11,
          total_reps: 10,
          total_sets: 1,
        },
      ],
      items: [createdWorkout.workout],
    };

    const calls: string[] = [];
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const request = input instanceof Request ? input : new Request(input);
      calls.push(`${request.method} ${request.url}`);

      if (request.url.includes("/api/v1/kettlebell/history")) {
        return jsonResponse(sampleHistory, 200);
      }
      if (request.url.includes("/api/v1/routines/routine-1/sessions")) {
        return jsonResponse(createdWorkout, 201);
      }
      if (request.method === "GET" && request.url.includes("/api/v1/routines?")) {
        return jsonResponse({ items: [sampleRoutine], total: 1 }, 200);
      }
      if (request.method === "POST" && request.url.endsWith("/api/v1/routines")) {
        return jsonResponse(sampleRoutine, 201);
      }
      return jsonResponse(sampleRoutine, 200);
    });

    const client = createApiClient({ baseUrl: "http://localhost:8000", fetch: mockFetch });

    const list = await fetchRoutines({ include_archived: true, habit_id: "habit-kb" }, client);
    expect(list.total).toBe(1);

    const detail = await fetchRoutine("routine-1", client);
    expect(detail.id).toBe("routine-1");

    const created = await createRoutine(
      {
        habit_id: "habit-kb",
        name: "Simple & Sinister",
        default_weight_unit: "kg",
        exercises: [
          {
            name: "Two-Hand Swings",
            target_sets: 5,
            target_reps: 10,
            target_weight: 24,
            weight_unit: "kg",
          },
        ],
      },
      client,
    );
    expect(created.name).toBe("Simple & Sinister");

    await updateRoutine("routine-1", { name: "S&S Updated" }, client);
    await archiveRoutine("routine-1", client);
    await restoreRoutine("routine-1", client);

    const completed = await completeRoutineSession(
      "routine-1",
      {
        local_date: "2026-12-26",
        notes: "Crisp sets",
        exercises: [
          {
            name: "Two-Hand Swings",
            sets: [{ reps: 10, weight: 24, weight_unit: "kg" }],
          },
        ],
      },
      { as_of_date: "2026-12-26" },
      client,
    );
    expect(completed.workout.total_volume_kg).toBe(240);

    const history = await fetchKettlebellHistory(
      { routine_id: "routine-1", display_unit: "lb", limit: 20 },
      client,
    );
    expect(history.display_unit).toBe("lb");
    expect(history.cumulative_volume).toBe(529.11);

    expect(calls).toEqual([
      "GET http://localhost:8000/api/v1/routines?include_archived=true&habit_id=habit-kb",
      "GET http://localhost:8000/api/v1/routines/routine-1",
      "POST http://localhost:8000/api/v1/routines",
      "PATCH http://localhost:8000/api/v1/routines/routine-1",
      "POST http://localhost:8000/api/v1/routines/routine-1/archive",
      "POST http://localhost:8000/api/v1/routines/routine-1/restore",
      "POST http://localhost:8000/api/v1/routines/routine-1/sessions?as_of_date=2026-12-26",
      "GET http://localhost:8000/api/v1/kettlebell/history?routine_id=routine-1&display_unit=lb&limit=20",
    ]);
  });

  it("surfaces ApiError on 404, 409, and 422 for Routine and Kettlebell endpoints", async () => {
    const notFoundClient = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: vi.fn<typeof fetch>(async () =>
        jsonResponse({ detail: "Routine 'missing' not found." }, 404),
      ),
    });
    await expect(fetchRoutine("missing", notFoundClient)).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      message: "Routine 'missing' not found.",
    });

    const conflictClient = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: vi.fn<typeof fetch>(async () =>
        jsonResponse({ detail: "Cannot log a workout for archived routine 'r1'." }, 409),
      ),
    });
    await expect(
      completeRoutineSession(
        "r1",
        {
          exercises: [{ name: "Swings", sets: [{ reps: 10, weight: 24, weight_unit: "kg" }] }],
        },
        undefined,
        conflictClient,
      ),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      message: "Cannot log a workout for archived routine 'r1'.",
    });

    const validationClient = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: vi.fn<typeof fetch>(async () =>
        jsonResponse({ detail: [{ msg: "List should have at least 1 item" }] }, 422),
      ),
    });
    await expect(
      createRoutine(
        {
          habit_id: "habit-kb",
          name: "Empty",
          default_weight_unit: "kg",
          exercises: [],
        },
        validationClient,
      ),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      message: "List should have at least 1 item",
    });
  });
});
