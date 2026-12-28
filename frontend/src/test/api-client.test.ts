import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  type AchievementListResponse,
  ApiError,
  archiveBook,
  archiveHabit,
  archiveRoutine,
  type Book,
  completeDailyKettlebellWorkout,
  completeRoutineSession,
  createApiClient,
  createBook,
  createHabit,
  createRoutine,
  type DashboardResponse,
  fetchAchievements,
  fetchBook,
  fetchBooks,
  fetchDailyKettlebellWorkout,
  fetchDashboard,
  fetchHabits,
  fetchHealth,
  fetchKettlebellExercises,
  fetchKettlebellHistory,
  fetchReadingHistory,
  fetchRoutine,
  fetchRoutines,
  fetchSessions,
  type GeneratedDailyWorkout,
  type Habit,
  type HealthResponse,
  type KettlebellExerciseCatalogResponse,
  type KettlebellHistoryResponse,
  logReadingSession,
  logSession,
  type ReadingHistoryResponse,
  type ReadingSessionCreatedResponse,
  type RoutineDetail,
  type RoutineSessionCreatedResponse,
  resolveApiBaseUrl,
  restoreBook,
  restoreHabit,
  restoreRoutine,
  type SessionLogCreatedResponse,
  updateBook,
  updateBookStatus,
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
        today_workout_minutes: 0,
      },
      today_habits: [],
      active_books: [],
      achievements_summary: {
        total_count: 14,
        unlocked_count: 0,
        recent_unlocks: [],
      },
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
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.booksAll });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.readingHistoryAll });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.achievementsAll });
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
        source: "routine",
        duration_minutes: null,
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

  it("invokes all Book and Reading API helpers with serialized params and typed responses", async () => {
    const sampleBook: Book = {
      id: "book-1",
      habit_id: "habit-read",
      habit_name: "Daily Reading",
      title: "Deep Work",
      author: "Cal Newport",
      status: "currently_reading",
      total_pages: 300,
      total_chapters: 10,
      notes: null,
      started_at: "2026-12-26T08:00:00Z",
      completed_at: null,
      is_archived: false,
      created_at: "2026-12-26T08:00:00Z",
      updated_at: "2026-12-26T08:00:00Z",
      progress: {
        pages_read: 45,
        chapters_read: 0,
        sessions_count: 1,
        last_read_date: "2026-12-26",
        percent_complete: 15,
      },
    };

    const createdReading: ReadingSessionCreatedResponse = {
      session: {
        id: "sess-read-1",
        habit_id: "habit-read",
        habit_name: "Daily Reading",
        habit_domain: "reading",
        habit_is_archived: false,
        logged_at: "2026-12-26T20:00:00Z",
        local_date: "2026-12-26",
        quantity: 45,
        unit: "pages",
        notes: "Great focus",
        payload_json: { kind: "reading_session", book_id: "book-1" },
      },
      book: sampleBook,
      streak: sampleHabit.streak,
    };

    const sampleHistory: ReadingHistoryResponse = {
      total_sessions: 1,
      total_pages_read: 45,
      total_chapters_read: 0,
      books_completed: 0,
      books_currently_reading: 1,
      books_in_queue: 0,
      items: [
        {
          session_id: "sess-read-1",
          habit_id: "habit-read",
          habit_name: "Daily Reading",
          book_id: "book-1",
          book_title: "Deep Work",
          book_author: "Cal Newport",
          unit: "pages",
          quantity: 45,
          mark_completed: false,
          local_date: "2026-12-26",
          logged_at: "2026-12-26T20:00:00Z",
          notes: "Great focus",
        },
      ],
    };

    const calls: string[] = [];
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const request = input instanceof Request ? input : new Request(input);
      calls.push(`${request.method} ${request.url}`);

      if (request.url.includes("/api/v1/reading/history")) {
        return jsonResponse(sampleHistory, 200);
      }
      if (request.url.includes("/api/v1/books/book-1/sessions")) {
        return jsonResponse(createdReading, 201);
      }
      if (request.method === "GET" && request.url.includes("/api/v1/books?")) {
        return jsonResponse({ items: [sampleBook], total: 1 }, 200);
      }
      if (request.method === "POST" && request.url.endsWith("/api/v1/books")) {
        return jsonResponse(sampleBook, 201);
      }
      return jsonResponse(sampleBook, 200);
    });

    const client = createApiClient({ baseUrl: "http://localhost:8000", fetch: mockFetch });

    const list = await fetchBooks(
      { status: "currently_reading", include_archived: true, habit_id: "habit-read" },
      client,
    );
    expect(list.total).toBe(1);

    const detail = await fetchBook("book-1", client);
    expect(detail.title).toBe("Deep Work");

    const created = await createBook(
      {
        habit_id: "habit-read",
        title: "Deep Work",
        author: "Cal Newport",
        status: "queue",
        total_pages: 300,
      },
      client,
    );
    expect(created.id).toBe("book-1");

    await updateBook("book-1", { title: "Deep Work (Revised)" }, client);
    await updateBookStatus("book-1", { status: "completed" }, client);
    await archiveBook("book-1", client);
    await restoreBook("book-1", client);

    const logged = await logReadingSession(
      "book-1",
      { quantity: 45, unit: "pages", local_date: "2026-12-26", mark_completed: false },
      { as_of_date: "2026-12-26" },
      client,
    );
    expect(logged.book.progress.pages_read).toBe(45);

    const history = await fetchReadingHistory({ book_id: "book-1", limit: 20 }, client);
    expect(history.total_pages_read).toBe(45);

    expect(calls).toEqual([
      "GET http://localhost:8000/api/v1/books?status=currently_reading&include_archived=true&habit_id=habit-read",
      "GET http://localhost:8000/api/v1/books/book-1",
      "POST http://localhost:8000/api/v1/books",
      "PATCH http://localhost:8000/api/v1/books/book-1",
      "POST http://localhost:8000/api/v1/books/book-1/status",
      "POST http://localhost:8000/api/v1/books/book-1/archive",
      "POST http://localhost:8000/api/v1/books/book-1/restore",
      "POST http://localhost:8000/api/v1/books/book-1/sessions?as_of_date=2026-12-26",
      "GET http://localhost:8000/api/v1/reading/history?book_id=book-1&limit=20",
    ]);

    const conflictClient = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: vi.fn<typeof fetch>(async () =>
        jsonResponse({ detail: "Cannot log a reading session for completed book 'book-1'." }, 409),
      ),
    });
    await expect(
      logReadingSession(
        "book-1",
        { quantity: 10, unit: "pages", mark_completed: false },
        undefined,
        conflictClient,
      ),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      message: "Cannot log a reading session for completed book 'book-1'.",
    });
  });

  it("calls GET /api/v1/achievements with serialized filters and returns typed AchievementListResponse", async () => {
    const payload: AchievementListResponse = {
      display_unit: "lb",
      total_count: 14,
      unlocked_count: 1,
      in_progress_count: 1,
      locked_count: 12,
      items: [
        {
          key: "kb_volume_500kg",
          title: "First Half-Ton",
          description: "Lift 500 kg of cumulative Kettlebell volume.",
          category: "volume",
          domain: "kettlebell",
          status: "unlocked",
          current_value: 1128.22,
          target_value: 1102.31,
          unit: "lb",
          percent_complete: 100,
          unlocked_at: "2026-12-26T15:00:00Z",
        },
      ],
    };

    let seenUrl = "";
    const client = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: vi.fn<typeof fetch>(async (input) => {
        const request = input instanceof Request ? input : new Request(input);
        seenUrl = `${request.method} ${request.url}`;
        return jsonResponse(payload, 200);
      }),
    });

    const result = await fetchAchievements(
      { category: "volume", status: "unlocked", display_unit: "lb", as_of_date: "2026-12-26" },
      client,
    );
    expect(result.unlocked_count).toBe(1);
    expect(result.items[0]?.unit).toBe("lb");
    expect(seenUrl).toBe(
      "GET http://localhost:8000/api/v1/achievements?category=volume&status=unlocked&display_unit=lb&as_of_date=2026-12-26",
    );
  });

  it("calls Kettlebell exercise catalog, daily workout generator, and daily session endpoints", async () => {
    const catalogPayload: KettlebellExerciseCatalogResponse = {
      total: 1,
      items: [
        {
          animation_key: "two_hand_swing",
          name: "Two-Hand Kettlebell Swing",
          movement_pattern: "hinge",
          default_reps: 15,
          default_weight_kg: 16,
          default_weight_lb: 35,
          form_cues: ["Hinge cleanly at the hips.", "Snap hips forward to chest height."],
        },
      ],
    };

    const dailyPayload: GeneratedDailyWorkout = {
      workout_key: "kb-daily-2026-12-27-20m",
      local_date: "2026-12-27",
      duration_minutes: 20,
      estimated_duration_minutes: 20,
      focus_slug: "hinge_power",
      focus_title: "Hinge & Power",
      name: "Daily Kettlebell — Hinge & Power (20 min)",
      description: "Posterior-chain power and crisp hip hinge conditioning.",
      weight_unit: "kg",
      exercises: [
        {
          position: 0,
          name: "Two-Hand Kettlebell Swing",
          animation_key: "two_hand_swing",
          movement_pattern: "hinge",
          target_sets: 4,
          target_reps: 15,
          target_weight: 16,
          weight_unit: "kg",
          estimated_minutes: 5,
          form_cues: ["Hinge cleanly at the hips.", "Snap hips forward to chest height."],
        },
      ],
    };

    const completedPayload: RoutineSessionCreatedResponse = {
      session: {
        id: "sess-daily-1",
        habit_id: "habit-kb",
        habit_name: "Kettlebell Training",
        habit_domain: "kettlebell",
        habit_is_archived: false,
        logged_at: "2026-12-27T12:00:00Z",
        local_date: "2026-12-27",
        quantity: 240,
        unit: "kg",
        notes: null,
        payload_json: {
          kind: "kettlebell_workout",
          source: "daily_generated",
          duration_minutes: 20,
        },
      },
      workout: {
        session_id: "sess-daily-1",
        habit_id: "habit-kb",
        habit_name: "Kettlebell Training",
        routine_id: null,
        routine_name: dailyPayload.name,
        source: "daily_generated",
        duration_minutes: 20,
        local_date: "2026-12-27",
        logged_at: "2026-12-27T12:00:00Z",
        notes: null,
        total_sets: 1,
        total_reps: 15,
        total_volume_kg: 240,
        total_volume_lb: 529.11,
        display_unit: "kg",
        display_volume: 240,
        exercises: [],
      },
      streak: sampleHabit.streak,
      newly_unlocked_achievements: [],
    };

    const calls: string[] = [];
    const client = createApiClient({
      baseUrl: "http://localhost:8000",
      fetch: vi.fn<typeof fetch>(async (input) => {
        const request = input instanceof Request ? input : new Request(input);
        calls.push(`${request.method} ${request.url}`);
        if (request.url.includes("/kettlebell/exercises")) {
          return jsonResponse(catalogPayload, 200);
        }
        if (request.url.includes("/kettlebell/daily-workout/sessions")) {
          return jsonResponse(completedPayload, 201);
        }
        return jsonResponse(dailyPayload, 200);
      }),
    });

    const catalog = await fetchKettlebellExercises(client);
    expect(catalog.total).toBe(1);
    expect(catalog.items[0]?.animation_key).toBe("two_hand_swing");

    const daily = await fetchDailyKettlebellWorkout(
      { duration_minutes: 20, local_date: "2026-12-27", weight_unit: "kg" },
      client,
    );
    expect(daily.workout_key).toBe("kb-daily-2026-12-27-20m");

    const completed = await completeDailyKettlebellWorkout(
      {
        habit_id: "habit-kb",
        duration_minutes: 20,
        workout_name: daily.name,
        workout_key: daily.workout_key,
        weight_unit: "kg",
        local_date: "2026-12-27",
        exercises: [
          {
            name: "Two-Hand Kettlebell Swing",
            sets: [{ reps: 15, weight: 16, weight_unit: "kg" }],
          },
        ],
      },
      { as_of_date: "2026-12-27" },
      client,
    );
    expect(completed.workout.source).toBe("daily_generated");
    expect(completed.workout.duration_minutes).toBe(20);

    expect(calls).toEqual([
      "GET http://localhost:8000/api/v1/kettlebell/exercises",
      "GET http://localhost:8000/api/v1/kettlebell/daily-workout?duration_minutes=20&local_date=2026-12-27&weight_unit=kg",
      "POST http://localhost:8000/api/v1/kettlebell/daily-workout/sessions?as_of_date=2026-12-27",
    ]);
  });
});
