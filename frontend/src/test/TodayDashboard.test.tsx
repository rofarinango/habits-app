import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type DashboardResponse,
  type SessionLogCreate,
  type SessionLogCreatedResponse,
} from "../api/client";
import { TodayDashboard } from "../features/dashboard/TodayDashboard";

const mockFetchDashboard = vi.fn<() => Promise<DashboardResponse>>();
const mockLogSession =
  vi.fn<(habitId: string, body: SessionLogCreate) => Promise<SessionLogCreatedResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchDashboard: () => mockFetchDashboard(),
    logSession: (habitId: string, body: SessionLogCreate) => mockLogSession(habitId, body),
  };
});

const populatedDashboard: DashboardResponse = {
  as_of_date: "2026-12-26",
  summary: {
    total_active_habits: 2,
    scheduled_today_count: 1,
    completed_today_count: 0,
  },
  today_habits: [
    {
      habit: {
        id: "habit-read",
        name: "Daily Reading",
        description: "Read non-fiction",
        domain: "reading",
        frequency_type: "daily",
        target_weekdays: null,
        target_value: 20,
        unit: "pages",
        config_json: {},
        is_archived: false,
        created_at: "2026-12-20T08:00:00Z",
        updated_at: "2026-12-20T08:00:00Z",
        streak: {
          current_streak: 3,
          longest_streak: 7,
          completed_today: false,
          total_sessions: 12,
          last_completed_date: "2026-12-25",
        },
      },
      is_scheduled_today: true,
      completed_today: false,
      today_session_count: 1,
      today_quantity_total: 10,
      latest_session: null,
    },
    {
      habit: {
        id: "habit-kb",
        name: "Kettlebell MWF",
        description: null,
        domain: "kettlebell",
        frequency_type: "weekly_days",
        target_weekdays: [1, 3, 5],
        target_value: null,
        unit: null,
        config_json: {},
        is_archived: false,
        created_at: "2026-12-20T08:00:00Z",
        updated_at: "2026-12-20T08:00:00Z",
        streak: {
          current_streak: 5,
          longest_streak: 5,
          completed_today: false,
          total_sessions: 5,
          last_completed_date: "2026-12-25",
        },
      },
      is_scheduled_today: false,
      completed_today: false,
      today_session_count: 0,
      today_quantity_total: 0,
      latest_session: null,
    },
  ],
  active_books: [],
  recent_sessions: [],
};

function renderDashboard(onNavigateToHabits = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    onNavigateToHabits,
    ...render(
      <QueryClientProvider client={queryClient}>
        <TodayDashboard asOfDate="2026-12-26" onNavigateToHabits={onNavigateToHabits} />
      </QueryClientProvider>,
    ),
  };
}

describe("TodayDashboard", () => {
  beforeEach(() => {
    mockFetchDashboard.mockReset();
    mockLogSession.mockReset();
  });

  it("renders loading state while dashboard is pending", () => {
    mockFetchDashboard.mockReturnValue(new Promise<DashboardResponse>(() => {}));

    renderDashboard();

    expect(screen.getByRole("status")).toHaveTextContent(/loading today's habits/i);
  });

  it("renders empty state CTA and triggers navigation to Habits", async () => {
    const user = userEvent.setup();
    mockFetchDashboard.mockResolvedValue({
      as_of_date: "2026-12-26",
      summary: {
        total_active_habits: 0,
        scheduled_today_count: 0,
        completed_today_count: 0,
      },
      today_habits: [],
      active_books: [],
      recent_sessions: [],
    });

    const { onNavigateToHabits } = renderDashboard();

    const cta = await screen.findByRole("button", { name: /create your first habit/i });
    await user.click(cta);
    expect(onNavigateToHabits).toHaveBeenCalledTimes(1);
  });

  it("renders server-computed streaks, progress, and submits Log Session dialog", async () => {
    const user = userEvent.setup();
    mockFetchDashboard.mockResolvedValue(populatedDashboard);
    mockLogSession.mockResolvedValue({
      session: {
        id: "session-new",
        habit_id: "habit-read",
        habit_name: "Daily Reading",
        habit_domain: "reading",
        habit_is_archived: false,
        logged_at: "2026-12-26T13:30:00Z",
        local_date: "2026-12-26",
        quantity: 10,
        unit: "pages",
        notes: "Finished chapter 3",
        payload_json: {},
      },
      streak: {
        current_streak: 4,
        longest_streak: 7,
        completed_today: true,
        total_sessions: 13,
        last_completed_date: "2026-12-26",
      },
    });

    renderDashboard();

    expect(await screen.findByText("Daily Reading")).toBeInTheDocument();
    expect(screen.getByText("0 / 1")).toBeInTheDocument();
    expect(screen.getByText("3d streak")).toBeInTheDocument();
    expect(screen.getByText("Best 7d")).toBeInTheDocument();
    expect(screen.getByText("Today: 10 / 20 pages")).toBeInTheDocument();
    expect(screen.getByText("Rest day")).toBeInTheDocument();

    const logButtons = screen.getAllByRole("button", { name: /log session/i });
    await user.click(logButtons[0] as HTMLElement);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/quantity/i), "10");
    await user.type(screen.getByLabelText(/notes/i), "Finished chapter 3");
    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(() => {
      expect(mockLogSession).toHaveBeenCalledWith("habit-read", {
        local_date: "2026-12-26",
        quantity: 10,
        unit: "pages",
        notes: "Finished chapter 3",
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      /logged daily reading · current streak: 4 days \(completed today\)/i,
    );
  });

  it("surfaces error alerts when dashboard loading or session logging fails", async () => {
    const user = userEvent.setup();
    mockFetchDashboard
      .mockRejectedValueOnce(new ApiError("Dashboard unavailable", 500))
      .mockResolvedValueOnce(populatedDashboard);
    mockLogSession.mockRejectedValueOnce(new ApiError("Cannot log to archived habit.", 409));

    renderDashboard();

    const loadAlert = await screen.findByRole("alert");
    expect(loadAlert).toHaveTextContent(/dashboard unavailable/i);

    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("Daily Reading")).toBeInTheDocument();

    const logButtons = screen.getAllByRole("button", { name: /log session/i });
    await user.click(logButtons[0] as HTMLElement);
    await user.click(screen.getByRole("button", { name: /save session/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot log to archived habit/i);
  });
});
