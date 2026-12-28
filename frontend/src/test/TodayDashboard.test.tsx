import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type DashboardResponse,
  type ReadingSessionCreate,
  type ReadingSessionCreatedResponse,
  type SessionLogCreate,
  type SessionLogCreatedResponse,
} from "../api/client";
import { TodayDashboard } from "../features/dashboard/TodayDashboard";

const mockFetchDashboard = vi.fn<() => Promise<DashboardResponse>>();
const mockLogSession =
  vi.fn<(habitId: string, body: SessionLogCreate) => Promise<SessionLogCreatedResponse>>();
const mockLogReadingSession =
  vi.fn<
    (
      bookId: string,
      body: ReadingSessionCreate,
      params?: { as_of_date?: string },
    ) => Promise<ReadingSessionCreatedResponse>
  >();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchDashboard: () => mockFetchDashboard(),
    logSession: (habitId: string, body: SessionLogCreate) => mockLogSession(habitId, body),
    logReadingSession: (
      bookId: string,
      body: ReadingSessionCreate,
      params?: { as_of_date?: string },
    ) => mockLogReadingSession(bookId, body, params),
  };
});

const populatedDashboard: DashboardResponse = {
  as_of_date: "2026-12-26",
  summary: {
    total_active_habits: 2,
    scheduled_today_count: 1,
    completed_today_count: 0,
    today_workout_minutes: 20,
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
  achievements_summary: {
    total_count: 14,
    unlocked_count: 0,
    recent_unlocks: [],
  },
  recent_sessions: [],
};

function renderDashboard(onNavigateToHabits = vi.fn(), onNavigateToAchievements = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    onNavigateToHabits,
    onNavigateToAchievements,
    ...render(
      <QueryClientProvider client={queryClient}>
        <TodayDashboard
          asOfDate="2026-12-26"
          onNavigateToHabits={onNavigateToHabits}
          onNavigateToAchievements={onNavigateToAchievements}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("TodayDashboard", () => {
  beforeEach(() => {
    mockFetchDashboard.mockReset();
    mockLogSession.mockReset();
    mockLogReadingSession.mockReset();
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
      newly_unlocked_achievements: [
        {
          key: "first_session",
          title: "First Step",
          description: "Log your very first Habit session.",
          category: "milestone",
          domain: "any",
          status: "unlocked",
          current_value: 1,
          target_value: 1,
          unit: "sessions",
          percent_complete: 100,
          unlocked_at: "2026-12-26T13:30:00Z",
        },
      ],
    });

    renderDashboard();

    expect(await screen.findByText("Daily Reading")).toBeInTheDocument();
    expect(screen.getByText("0 / 1")).toBeInTheDocument();
    expect(screen.getByText("20 min")).toBeInTheDocument();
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

    expect(
      await screen.findByText(/logged daily reading · current streak: 4 days/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Achievement Unlocked" })).toHaveTextContent(
      "First Step",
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

  it("renders Currently Reading active books on Today and supports 1-tap reading session logging", async () => {
    const user = userEvent.setup();
    const activeBook = {
      id: "book-active-1",
      habit_id: "habit-read",
      habit_name: "Daily Reading",
      title: "Deep Work",
      author: "Cal Newport",
      status: "currently_reading" as const,
      total_pages: 300,
      total_chapters: 10,
      notes: null,
      started_at: "2026-12-25T08:00:00Z",
      completed_at: null,
      is_archived: false,
      created_at: "2026-12-20T08:00:00Z",
      updated_at: "2026-12-25T08:00:00Z",
      progress: {
        pages_read: 45,
        chapters_read: 0,
        sessions_count: 1,
        last_read_date: "2026-12-25",
        percent_complete: 15,
      },
    };

    mockFetchDashboard.mockResolvedValue({
      ...populatedDashboard,
      active_books: [activeBook],
    });
    mockLogReadingSession.mockResolvedValue({
      session: {
        id: "sess-book-1",
        habit_id: "habit-read",
        habit_name: "Daily Reading",
        habit_domain: "reading",
        habit_is_archived: false,
        logged_at: "2026-12-26T20:00:00Z",
        local_date: "2026-12-26",
        quantity: 25,
        unit: "pages",
        notes: null,
        payload_json: { kind: "reading_session", book_id: "book-active-1" },
      },
      book: {
        ...activeBook,
        progress: {
          pages_read: 70,
          chapters_read: 0,
          sessions_count: 2,
          last_read_date: "2026-12-26",
          percent_complete: 23.3,
        },
      },
      streak: {
        current_streak: 4,
        longest_streak: 7,
        completed_today: true,
        total_sessions: 13,
        last_completed_date: "2026-12-26",
      },
      newly_unlocked_achievements: [
        {
          key: "first_session",
          title: "First Step",
          description: "Log your very first Habit session.",
          category: "milestone",
          domain: "any",
          status: "unlocked",
          current_value: 1,
          target_value: 1,
          unit: "sessions",
          percent_complete: 100,
          unlocked_at: "2026-12-26T13:30:00Z",
        },
      ],
    });

    renderDashboard();

    expect(await screen.findByText("Currently Reading")).toBeInTheDocument();
    expect(screen.getByText("Deep Work")).toBeInTheDocument();
    expect(screen.getByText("15%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /log reading/i }));
    await user.type(await screen.findByLabelText(/amount read/i), "25");
    await user.click(screen.getByRole("button", { name: /save reading session/i }));

    await waitFor(() => {
      expect(mockLogReadingSession).toHaveBeenCalledWith(
        "book-active-1",
        {
          quantity: 25,
          unit: "pages",
          local_date: "2026-12-26",
          notes: null,
          mark_completed: false,
        },
        { as_of_date: "2026-12-26" },
      );
    });
    expect(
      await screen.findByText(/logged deep work · current streak: 4 days/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Achievement Unlocked" })).toHaveTextContent(
      "First Step",
    );
  });

  it("renders Achievements summary card and triggers navigation to Achievements catalog", async () => {
    const user = userEvent.setup();
    mockFetchDashboard.mockResolvedValue({
      ...populatedDashboard,
      achievements_summary: {
        total_count: 14,
        unlocked_count: 2,
        recent_unlocks: [
          {
            key: "first_session",
            title: "First Step",
            description: "Log your very first Habit session.",
            category: "milestone",
            domain: "any",
            status: "unlocked",
            current_value: 2,
            target_value: 1,
            unit: "sessions",
            percent_complete: 100,
            unlocked_at: "2026-12-26T12:00:00Z",
          },
        ],
      },
    });

    const { onNavigateToAchievements } = renderDashboard();

    expect(await screen.findByText("2 of 14 unlocked")).toBeInTheDocument();
    expect(screen.getByText("First Step")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /view achievements/i }));
    expect(onNavigateToAchievements).toHaveBeenCalledTimes(1);
  });
});
