import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getLocalIsoDate } from "../lib/date";
import {
  archiveHabit,
  archiveRoutine,
  completeRoutineSession,
  createHabit,
  createRoutine,
  type FetchHabitsParams,
  type FetchKettlebellHistoryParams,
  type FetchRoutinesParams,
  type FetchSessionsParams,
  fetchDashboard,
  fetchHabits,
  fetchHealth,
  fetchKettlebellHistory,
  fetchRoutine,
  fetchRoutines,
  fetchSessions,
  type HabitCreate,
  type HabitUpdate,
  logSession,
  type RoutineCreate,
  type RoutineSessionCreate,
  type RoutineUpdate,
  restoreHabit,
  restoreRoutine,
  type SessionLogCreate,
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
};

export async function invalidateHabitDomainQueries(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboardAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.habitsAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.sessionsAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routinesAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.kettlebellHistoryAll }),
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
