import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import {
  type AchievementListResponse,
  ApiError,
  type BookListResponse,
  type DashboardResponse,
  type HabitListResponse,
  type HealthResponse,
  type RoutineListResponse,
  type SessionLogListResponse,
} from "../api/client";

const mockFetchHealth = vi.fn<() => Promise<HealthResponse>>();
const mockFetchDashboard = vi.fn<() => Promise<DashboardResponse>>();
const mockFetchHabits = vi.fn<() => Promise<HabitListResponse>>();
const mockFetchRoutines = vi.fn<() => Promise<RoutineListResponse>>();
const mockFetchBooks = vi.fn<() => Promise<BookListResponse>>();
const mockFetchSessions = vi.fn<() => Promise<SessionLogListResponse>>();
const mockFetchAchievements = vi.fn<() => Promise<AchievementListResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchHealth: () => mockFetchHealth(),
    fetchDashboard: () => mockFetchDashboard(),
    fetchHabits: () => mockFetchHabits(),
    fetchRoutines: () => mockFetchRoutines(),
    fetchBooks: () => mockFetchBooks(),
    fetchSessions: () => mockFetchSessions(),
    fetchAchievements: () => mockFetchAchievements(),
  };
});

const emptyDashboard: DashboardResponse = {
  as_of_date: "2026-12-26",
  summary: {
    total_active_habits: 0,
    scheduled_today_count: 0,
    completed_today_count: 0,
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

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
}

describe("App shell", () => {
  beforeEach(() => {
    mockFetchHealth.mockReset();
    mockFetchDashboard.mockReset();
    mockFetchHabits.mockReset();
    mockFetchRoutines.mockReset();
    mockFetchBooks.mockReset();
    mockFetchSessions.mockReset();
    mockFetchAchievements.mockReset();
    mockFetchDashboard.mockResolvedValue(emptyDashboard);
    mockFetchHabits.mockResolvedValue({ items: [], total: 0 });
    mockFetchRoutines.mockResolvedValue({ items: [], total: 0 });
    mockFetchBooks.mockResolvedValue({ items: [], total: 0 });
    mockFetchSessions.mockResolvedValue({ items: [], total: 0 });
    mockFetchAchievements.mockResolvedValue({
      display_unit: "kg",
      total_count: 14,
      unlocked_count: 2,
      in_progress_count: 1,
      locked_count: 11,
      items: [],
    });
  });

  it("renders a loading state while the health check is pending", () => {
    mockFetchHealth.mockReturnValue(new Promise<HealthResponse>(() => {}));

    renderApp();

    expect(screen.getByRole("heading", { name: "Habits App" })).toBeInTheDocument();
    expect(screen.getByText(/checking…/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /refresh status/i })).toBeDisabled();
  });

  it("renders healthy API status and switches between Today, Routines, Reading, Habits, and History views", async () => {
    const user = userEvent.setup();
    mockFetchHealth.mockResolvedValue({
      status: "ok",
      version: "0.1.0",
      environment: "development",
      database: "ok",
      timestamp: "2026-12-26T12:00:00Z",
    });

    renderApp();

    expect(await screen.findByText("Healthy")).toBeInTheDocument();
    expect(screen.getAllByText(/0\.1\.0/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/development/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: /refresh status/i })).toBeEnabled();

    const primaryNav = screen.getByRole("navigation", { name: "Primary navigation" });
    const mobileNav = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(within(mobileNav).getAllByRole("button")).toHaveLength(5);

    await user.click(within(primaryNav).getByRole("button", { name: "Routines" }));
    expect(screen.getByRole("heading", { name: "Routines" })).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole("button", { name: "Reading" }));
    expect(screen.getByRole("heading", { name: "Reading" })).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole("button", { name: "Habits" }));
    expect(screen.getByRole("heading", { name: "Habits" })).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole("button", { name: "History" }));
    expect(screen.getByRole("heading", { name: "History" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Achievements" }));
    expect(screen.getByRole("heading", { name: "Achievements" })).toBeInTheDocument();

    await user.click(within(primaryNav).getByRole("button", { name: "Today" }));
    expect(await screen.findByRole("heading", { name: "Today" })).toBeInTheDocument();
  });

  it("renders an accessible error alert on health failure and recovers on refresh click", async () => {
    const user = userEvent.setup();

    mockFetchHealth
      .mockRejectedValueOnce(new ApiError("Backend service is degraded (HTTP 503).", 503))
      .mockResolvedValueOnce({
        status: "ok",
        version: "0.1.0",
        environment: "development",
        database: "ok",
        timestamp: "2026-12-26T12:05:00Z",
      });

    renderApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/backend health check failed/i);
    expect(alert).toHaveTextContent(/backend service is degraded \(http 503\)/i);

    await user.click(screen.getByRole("button", { name: /refresh status/i }));

    await waitFor(() => {
      expect(screen.getByText("Healthy")).toBeInTheDocument();
    });
    expect(mockFetchHealth).toHaveBeenCalledTimes(2);
  });

  it("surfaces an error alert when the backend reports a degraded payload", async () => {
    mockFetchHealth.mockResolvedValue({
      status: "degraded",
      version: "0.1.0",
      environment: "development",
      database: "error",
      timestamp: "2026-12-26T12:10:00Z",
    });

    renderApp();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/backend reported a degraded status/i);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });
});
