import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getLocalIsoDate } from "../lib/date";
import {
  archiveHabit,
  createHabit,
  type FetchHabitsParams,
  type FetchSessionsParams,
  fetchDashboard,
  fetchHabits,
  fetchHealth,
  fetchSessions,
  type HabitCreate,
  type HabitUpdate,
  logSession,
  restoreHabit,
  type SessionLogCreate,
  updateHabit,
} from "./client";

export const queryKeys = {
  health: ["health"] as const,
  dashboardAll: ["dashboard"] as const,
  dashboard: (asOfDate: string) => ["dashboard", asOfDate] as const,
  habitsAll: ["habits"] as const,
  habits: (params: FetchHabitsParams) => ["habits", params] as const,
  sessionsAll: ["sessions"] as const,
  sessions: (params: FetchSessionsParams) => ["sessions", params] as const,
};

export async function invalidateHabitDomainQueries(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboardAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.habitsAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.sessionsAll }),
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
