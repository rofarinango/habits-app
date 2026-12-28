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

export type WeightUnit = components["schemas"]["RoutineResponse"]["default_weight_unit"];
export type RoutineExerciseInput = components["schemas"]["RoutineExerciseInput"];
export type RoutineExercise = components["schemas"]["RoutineExerciseResponse"];
export type PreviousSetPerformance = components["schemas"]["PreviousSetPerformanceResponse"];
export type PreviousExercisePerformance =
  components["schemas"]["PreviousExercisePerformanceResponse"];
export type PreviousWorkoutSummary = components["schemas"]["PreviousWorkoutSummaryResponse"];
export type RoutineCreate = components["schemas"]["RoutineCreate"];
export type RoutineUpdate = components["schemas"]["RoutineUpdate"];
export type Routine = components["schemas"]["RoutineResponse"];
export type RoutineDetail = components["schemas"]["RoutineDetailResponse"];
export type RoutineListResponse = components["schemas"]["RoutineListResponse"];
export type WorkoutSetCreate = components["schemas"]["WorkoutSetCreate"];
export type WorkoutExerciseCreate = components["schemas"]["WorkoutExerciseCreate"];
export type RoutineSessionCreate = components["schemas"]["RoutineSessionCreate"];
export type WorkoutSet = components["schemas"]["WorkoutSetResponse"];
export type WorkoutExercise = components["schemas"]["WorkoutExerciseResponse"];
export type KettlebellWorkoutSummary = components["schemas"]["KettlebellWorkoutSummaryResponse"];
export type RoutineSessionCreatedResponse = components["schemas"]["RoutineSessionCreatedResponse"];
export type VolumeTrendPoint = components["schemas"]["VolumeTrendPointResponse"];
export type KettlebellHistoryResponse = components["schemas"]["KettlebellHistoryResponse"];
export type KettlebellExerciseCatalogItem = components["schemas"]["KettlebellExerciseCatalogItem"];
export type KettlebellExerciseCatalogResponse =
  components["schemas"]["KettlebellExerciseCatalogResponse"];
export type GeneratedDailyWorkoutExercise = components["schemas"]["GeneratedDailyWorkoutExercise"];
export type GeneratedDailyWorkout = components["schemas"]["GeneratedDailyWorkoutResponse"];
export type DailyWorkoutSessionCreate = components["schemas"]["DailyWorkoutSessionCreate"];
export type WorkoutSource = NonNullable<KettlebellWorkoutSummary["source"]>;

export type BookStatus = components["schemas"]["BookResponse"]["status"];
export type ReadingUnit = components["schemas"]["ReadingSessionCreate"]["unit"];
export type BookProgress = components["schemas"]["BookProgressResponse"];
export type BookCreate = components["schemas"]["BookCreate"];
export type BookUpdate = components["schemas"]["BookUpdate"];
export type BookStatusUpdate = components["schemas"]["BookStatusUpdate"];
export type Book = components["schemas"]["BookResponse"];
export type BookStatusResponse = components["schemas"]["BookStatusResponse"];
export type BookListResponse = components["schemas"]["BookListResponse"];
export type ReadingSessionCreate = components["schemas"]["ReadingSessionCreate"];
export type ReadingSessionSummary = components["schemas"]["ReadingSessionSummaryResponse"];
export type ReadingSessionCreatedResponse = components["schemas"]["ReadingSessionCreatedResponse"];
export type ReadingHistoryResponse = components["schemas"]["ReadingHistoryResponse"];

export type AchievementCategory = components["schemas"]["AchievementResponse"]["category"];
export type AchievementStatus = components["schemas"]["AchievementResponse"]["status"];
export type AchievementDomain = components["schemas"]["AchievementResponse"]["domain"];
export type AchievementUnit = components["schemas"]["AchievementResponse"]["unit"];
export type Achievement = components["schemas"]["AchievementResponse"];
export type AchievementListResponse = components["schemas"]["AchievementListResponse"];
export type DashboardAchievementsSummary = components["schemas"]["DashboardAchievementsSummary"];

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

export interface FetchRoutinesParams {
  include_archived?: boolean;
  habit_id?: string;
}

export interface FetchKettlebellHistoryParams {
  routine_id?: string;
  habit_id?: string;
  from_date?: string;
  to_date?: string;
  display_unit?: WeightUnit;
  limit?: number;
}

export interface FetchDailyKettlebellWorkoutParams {
  duration_minutes?: number;
  local_date?: string;
  weight_unit?: WeightUnit;
}

export interface FetchBooksParams {
  status?: BookStatus;
  habit_id?: string;
  include_archived?: boolean;
}

export interface FetchReadingHistoryParams {
  book_id?: string;
  habit_id?: string;
  from_date?: string;
  to_date?: string;
  limit?: number;
}

export interface FetchAchievementsParams {
  category?: AchievementCategory;
  status?: AchievementStatus;
  display_unit?: WeightUnit;
  as_of_date?: string;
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

export async function fetchRoutines(
  params?: FetchRoutinesParams,
  client: ApiClient = apiClient,
): Promise<RoutineListResponse> {
  const result = await client.GET("/api/v1/routines", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch routines");
}

export async function fetchRoutine(
  routineId: string,
  client: ApiClient = apiClient,
): Promise<RoutineDetail> {
  const result = await client.GET("/api/v1/routines/{routine_id}", {
    params: {
      path: { routine_id: routineId },
    },
  });
  return assertOk(result, "Fetch routine");
}

export async function createRoutine(
  body: RoutineCreate,
  client: ApiClient = apiClient,
): Promise<RoutineDetail> {
  const result = await client.POST("/api/v1/routines", {
    body,
  });
  return assertOk(result, "Create routine");
}

export async function updateRoutine(
  routineId: string,
  body: RoutineUpdate,
  client: ApiClient = apiClient,
): Promise<RoutineDetail> {
  const result = await client.PATCH("/api/v1/routines/{routine_id}", {
    params: {
      path: { routine_id: routineId },
    },
    body,
  });
  return assertOk(result, "Update routine");
}

export async function archiveRoutine(
  routineId: string,
  client: ApiClient = apiClient,
): Promise<RoutineDetail> {
  const result = await client.POST("/api/v1/routines/{routine_id}/archive", {
    params: {
      path: { routine_id: routineId },
    },
  });
  return assertOk(result, "Archive routine");
}

export async function restoreRoutine(
  routineId: string,
  client: ApiClient = apiClient,
): Promise<RoutineDetail> {
  const result = await client.POST("/api/v1/routines/{routine_id}/restore", {
    params: {
      path: { routine_id: routineId },
    },
  });
  return assertOk(result, "Restore routine");
}

export async function completeRoutineSession(
  routineId: string,
  body: RoutineSessionCreate,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<RoutineSessionCreatedResponse> {
  const result = await client.POST("/api/v1/routines/{routine_id}/sessions", {
    params: {
      path: { routine_id: routineId },
      query: params,
    },
    body,
  });
  return assertOk(result, "Complete routine session");
}

export async function fetchKettlebellHistory(
  params?: FetchKettlebellHistoryParams,
  client: ApiClient = apiClient,
): Promise<KettlebellHistoryResponse> {
  const result = await client.GET("/api/v1/kettlebell/history", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch kettlebell history");
}

export async function fetchKettlebellExercises(
  client: ApiClient = apiClient,
): Promise<KettlebellExerciseCatalogResponse> {
  const result = await client.GET("/api/v1/kettlebell/exercises");
  return assertOk(result, "Fetch kettlebell exercise catalog");
}

export async function fetchDailyKettlebellWorkout(
  params?: FetchDailyKettlebellWorkoutParams,
  client: ApiClient = apiClient,
): Promise<GeneratedDailyWorkout> {
  const result = await client.GET("/api/v1/kettlebell/daily-workout", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch daily kettlebell workout");
}

export async function completeDailyKettlebellWorkout(
  body: DailyWorkoutSessionCreate,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<RoutineSessionCreatedResponse> {
  const result = await client.POST("/api/v1/kettlebell/daily-workout/sessions", {
    params: params ? { query: params } : undefined,
    body,
  });
  return assertOk(result, "Complete daily kettlebell workout");
}

export async function fetchBooks(
  params?: FetchBooksParams,
  client: ApiClient = apiClient,
): Promise<BookListResponse> {
  const result = await client.GET("/api/v1/books", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch books");
}

export async function fetchBook(bookId: string, client: ApiClient = apiClient): Promise<Book> {
  const result = await client.GET("/api/v1/books/{book_id}", {
    params: {
      path: { book_id: bookId },
    },
  });
  return assertOk(result, "Fetch book");
}

export async function createBook(body: BookCreate, client: ApiClient = apiClient): Promise<Book> {
  const result = await client.POST("/api/v1/books", {
    body,
  });
  return assertOk(result, "Create book");
}

export async function updateBook(
  bookId: string,
  body: BookUpdate,
  client: ApiClient = apiClient,
): Promise<Book> {
  const result = await client.PATCH("/api/v1/books/{book_id}", {
    params: {
      path: { book_id: bookId },
    },
    body,
  });
  return assertOk(result, "Update book");
}

export async function updateBookStatus(
  bookId: string,
  body: BookStatusUpdate,
  client: ApiClient = apiClient,
): Promise<BookStatusResponse> {
  const result = await client.POST("/api/v1/books/{book_id}/status", {
    params: {
      path: { book_id: bookId },
    },
    body,
  });
  return assertOk(result, "Update book status");
}

export async function archiveBook(bookId: string, client: ApiClient = apiClient): Promise<Book> {
  const result = await client.POST("/api/v1/books/{book_id}/archive", {
    params: {
      path: { book_id: bookId },
    },
  });
  return assertOk(result, "Archive book");
}

export async function restoreBook(bookId: string, client: ApiClient = apiClient): Promise<Book> {
  const result = await client.POST("/api/v1/books/{book_id}/restore", {
    params: {
      path: { book_id: bookId },
    },
  });
  return assertOk(result, "Restore book");
}

export async function logReadingSession(
  bookId: string,
  body: ReadingSessionCreate,
  params?: FetchDashboardParams,
  client: ApiClient = apiClient,
): Promise<ReadingSessionCreatedResponse> {
  const result = await client.POST("/api/v1/books/{book_id}/sessions", {
    params: {
      path: { book_id: bookId },
      query: params,
    },
    body,
  });
  return assertOk(result, "Log reading session");
}

export async function fetchReadingHistory(
  params?: FetchReadingHistoryParams,
  client: ApiClient = apiClient,
): Promise<ReadingHistoryResponse> {
  const result = await client.GET("/api/v1/reading/history", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch reading history");
}

export async function fetchAchievements(
  params?: FetchAchievementsParams,
  client: ApiClient = apiClient,
): Promise<AchievementListResponse> {
  const result = await client.GET("/api/v1/achievements", {
    params: params ? { query: params } : undefined,
  });
  return assertOk(result, "Fetch achievements");
}
