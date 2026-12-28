import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getLocalIsoDate } from "../lib/date";
import {
  archiveBook,
  archiveHabit,
  archiveRoutine,
  type BookCreate,
  type BookStatusUpdate,
  type BookUpdate,
  completeDailyKettlebellWorkout,
  completeRoutineSession,
  createBook,
  createHabit,
  createRoutine,
  type DailyWorkoutSessionCreate,
  type FetchAchievementsParams,
  type FetchBooksParams,
  type FetchDailyKettlebellWorkoutParams,
  type FetchHabitsParams,
  type FetchKettlebellHistoryParams,
  type FetchReadingHistoryParams,
  type FetchRoutinesParams,
  type FetchSessionsParams,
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
  type HabitCreate,
  type HabitUpdate,
  logReadingSession,
  logSession,
  type ReadingSessionCreate,
  type RoutineCreate,
  type RoutineSessionCreate,
  type RoutineUpdate,
  restoreBook,
  restoreHabit,
  restoreRoutine,
  type SessionLogCreate,
  updateBook,
  updateBookStatus,
  updateHabit,
  updateRoutine,
} from "./client";

export const queryKeys = {
  health: ["health"] as const,
  dashboardAll: ["dashboard"] as const,
  dashboard: (asOfDate: string) => ["dashboard", asOfDate] as const,
  habitsAll: ["habits"] as const,
  habits: (params: FetchHabitsParams) => ["habits", params] as const,
  sessionsAll: ["sessions"] as const,
  sessions: (params: FetchSessionsParams) => ["sessions", params] as const,
  routinesAll: ["routines"] as const,
  routines: (params: FetchRoutinesParams) => ["routines", params] as const,
  routine: (routineId: string) => ["routines", "detail", routineId] as const,
  kettlebellHistoryAll: ["kettlebellHistory"] as const,
  kettlebellHistory: (params: FetchKettlebellHistoryParams) =>
    ["kettlebellHistory", params] as const,
  kettlebellExercises: ["kettlebellExercises"] as const,
  dailyKettlebellWorkout: (params: FetchDailyKettlebellWorkoutParams) =>
    ["dailyKettlebellWorkout", params] as const,
  booksAll: ["books"] as const,
  books: (params: FetchBooksParams) => ["books", params] as const,
  book: (bookId: string) => ["books", "detail", bookId] as const,
  readingHistoryAll: ["readingHistory"] as const,
  readingHistory: (params: FetchReadingHistoryParams) => ["readingHistory", params] as const,
  achievementsAll: ["achievements"] as const,
  achievements: (params: FetchAchievementsParams) => ["achievements", params] as const,
};

export async function invalidateHabitDomainQueries(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboardAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.habitsAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.sessionsAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routinesAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.kettlebellHistoryAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.booksAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.readingHistoryAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.achievementsAll }),
  ]);
}

export function useHealthQuery() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => fetchHealth(),
    retry: false,
  });
}

export function useDashboardQuery(asOfDate: string = getLocalIsoDate()) {
  return useQuery({
    queryKey: queryKeys.dashboard(asOfDate),
    queryFn: () => fetchDashboard({ as_of_date: asOfDate }),
  });
}

export function useHabitsQuery(params?: FetchHabitsParams) {
  const effectiveParams: FetchHabitsParams = {
    as_of_date: params?.as_of_date ?? getLocalIsoDate(),
    include_archived: params?.include_archived ?? false,
    ...(params?.domain ? { domain: params.domain } : {}),
  };
  return useQuery({
    queryKey: queryKeys.habits(effectiveParams),
    queryFn: () => fetchHabits(effectiveParams),
  });
}

export function useSessionsQuery(params?: FetchSessionsParams) {
  const effectiveParams: FetchSessionsParams = params ?? {};
  return useQuery({
    queryKey: queryKeys.sessions(effectiveParams),
    queryFn: () => fetchSessions(effectiveParams),
  });
}

export function useRoutinesQuery(params?: FetchRoutinesParams) {
  const effectiveParams: FetchRoutinesParams = {
    include_archived: params?.include_archived ?? false,
    ...(params?.habit_id ? { habit_id: params.habit_id } : {}),
  };
  return useQuery({
    queryKey: queryKeys.routines(effectiveParams),
    queryFn: () => fetchRoutines(effectiveParams),
  });
}

export function useRoutineQuery(routineId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.routine(routineId ?? ""),
    queryFn: () => fetchRoutine(routineId as string),
    enabled: Boolean(routineId),
  });
}

export function useKettlebellHistoryQuery(params?: FetchKettlebellHistoryParams) {
  const effectiveParams: FetchKettlebellHistoryParams = {
    display_unit: params?.display_unit ?? "kg",
    ...(params?.routine_id ? { routine_id: params.routine_id } : {}),
    ...(params?.habit_id ? { habit_id: params.habit_id } : {}),
    ...(params?.from_date ? { from_date: params.from_date } : {}),
    ...(params?.to_date ? { to_date: params.to_date } : {}),
    ...(params?.limit !== undefined ? { limit: params.limit } : {}),
  };
  return useQuery({
    queryKey: queryKeys.kettlebellHistory(effectiveParams),
    queryFn: () => fetchKettlebellHistory(effectiveParams),
  });
}

export function useKettlebellExerciseCatalogQuery() {
  return useQuery({
    queryKey: queryKeys.kettlebellExercises,
    queryFn: () => fetchKettlebellExercises(),
    staleTime: 1000 * 60 * 30,
  });
}

export function useDailyKettlebellWorkoutQuery(
  params?: FetchDailyKettlebellWorkoutParams,
  options?: { enabled?: boolean },
) {
  const effectiveParams: FetchDailyKettlebellWorkoutParams = {
    duration_minutes: params?.duration_minutes ?? 15,
    local_date: params?.local_date ?? getLocalIsoDate(),
    weight_unit: params?.weight_unit ?? "kg",
  };
  return useQuery({
    queryKey: queryKeys.dailyKettlebellWorkout(effectiveParams),
    queryFn: () => fetchDailyKettlebellWorkout(effectiveParams),
    enabled: options?.enabled ?? true,
  });
}

export function useBooksQuery(params?: FetchBooksParams) {
  const effectiveParams: FetchBooksParams = {
    include_archived: params?.include_archived ?? false,
    ...(params?.status ? { status: params.status } : {}),
    ...(params?.habit_id ? { habit_id: params.habit_id } : {}),
  };
  return useQuery({
    queryKey: queryKeys.books(effectiveParams),
    queryFn: () => fetchBooks(effectiveParams),
  });
}

export function useBookQuery(bookId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.book(bookId ?? ""),
    queryFn: () => fetchBook(bookId as string),
    enabled: Boolean(bookId),
  });
}

export function useReadingHistoryQuery(params?: FetchReadingHistoryParams) {
  const effectiveParams: FetchReadingHistoryParams = {
    ...(params?.book_id ? { book_id: params.book_id } : {}),
    ...(params?.habit_id ? { habit_id: params.habit_id } : {}),
    ...(params?.from_date ? { from_date: params.from_date } : {}),
    ...(params?.to_date ? { to_date: params.to_date } : {}),
    ...(params?.limit !== undefined ? { limit: params.limit } : {}),
  };
  return useQuery({
    queryKey: queryKeys.readingHistory(effectiveParams),
    queryFn: () => fetchReadingHistory(effectiveParams),
  });
}

export function useAchievementsQuery(params?: FetchAchievementsParams) {
  const effectiveParams: FetchAchievementsParams = {
    display_unit: params?.display_unit ?? "kg",
    as_of_date: params?.as_of_date ?? getLocalIsoDate(),
    ...(params?.category ? { category: params.category } : {}),
    ...(params?.status ? { status: params.status } : {}),
  };
  return useQuery({
    queryKey: queryKeys.achievements(effectiveParams),
    queryFn: () => fetchAchievements(effectiveParams),
  });
}

export function useCreateHabitMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: HabitCreate) => createHabit(body, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useUpdateHabitMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ habitId, body }: { habitId: string; body: HabitUpdate }) =>
      updateHabit(habitId, body, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useArchiveHabitMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (habitId: string) => archiveHabit(habitId, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useRestoreHabitMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (habitId: string) => restoreHabit(habitId, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useLogSessionMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ habitId, body }: { habitId: string; body: SessionLogCreate }) =>
      logSession(habitId, body, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useCreateRoutineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RoutineCreate) => createRoutine(body),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useUpdateRoutineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ routineId, body }: { routineId: string; body: RoutineUpdate }) =>
      updateRoutine(routineId, body),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useArchiveRoutineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (routineId: string) => archiveRoutine(routineId),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useRestoreRoutineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (routineId: string) => restoreRoutine(routineId),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useCompleteRoutineSessionMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ routineId, body }: { routineId: string; body: RoutineSessionCreate }) =>
      completeRoutineSession(routineId, body, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useCompleteDailyWorkoutSessionMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: DailyWorkoutSessionCreate) =>
      completeDailyKettlebellWorkout(body, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useCreateBookMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BookCreate) => createBook(body),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useUpdateBookMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookId, body }: { bookId: string; body: BookUpdate }) =>
      updateBook(bookId, body),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useUpdateBookStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookId, body }: { bookId: string; body: BookStatusUpdate }) =>
      updateBookStatus(bookId, body),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useArchiveBookMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookId: string) => archiveBook(bookId),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useRestoreBookMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookId: string) => restoreBook(bookId),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}

export function useLogReadingSessionMutation(asOfDate: string = getLocalIsoDate()) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookId, body }: { bookId: string; body: ReadingSessionCreate }) =>
      logReadingSession(bookId, body, { as_of_date: asOfDate }),
    onSuccess: () => invalidateHabitDomainQueries(queryClient),
  });
}
