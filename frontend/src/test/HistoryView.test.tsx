import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type FetchSessionsParams,
  type HabitListResponse,
  type SessionLogListResponse,
} from "../api/client";
import { HistoryView } from "../features/history/HistoryView";

const mockFetchHabits = vi.fn<() => Promise<HabitListResponse>>();
const mockFetchSessions =
  vi.fn<(params?: FetchSessionsParams) => Promise<SessionLogListResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchHabits: () => mockFetchHabits(),
    fetchSessions: (params?: FetchSessionsParams) => mockFetchSessions(params),
  };
});

const habitsFixture: HabitListResponse = {
  items: [
    {
      id: "habit-1",
      name: "Daily Reading",
      description: null,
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
        current_streak: 2,
        longest_streak: 2,
        completed_today: true,
        total_sessions: 2,
        last_completed_date: "2026-12-26",
      },
    },
    {
      id: "habit-2",
      name: "Archived Mobility",
      description: null,
      domain: "generic",
      frequency_type: "daily",
      target_weekdays: null,
      target_value: null,
      unit: null,
      config_json: {},
      is_archived: true,
      created_at: "2026-12-19T08:00:00Z",
      updated_at: "2026-12-25T08:00:00Z",
      streak: {
        current_streak: 0,
        longest_streak: 1,
        completed_today: false,
        total_sessions: 1,
        last_completed_date: "2026-12-24",
      },
    },
  ],
  total: 2,
};

const sessionsFixture: SessionLogListResponse = {
  items: [
    {
      id: "session-2",
      habit_id: "habit-1",
      habit_name: "Daily Reading",
      habit_domain: "reading",
      habit_is_archived: false,
      logged_at: "2026-12-26T14:00:00Z",
      local_date: "2026-12-26",
      quantity: 25,
      unit: "pages",
      notes: "Great chapter",
      payload_json: {},
    },
    {
      id: "session-1",
      habit_id: "habit-2",
      habit_name: "Archived Mobility",
      habit_domain: "generic",
      habit_is_archived: true,
      logged_at: "2026-12-24T09:00:00Z",
      local_date: "2026-12-24",
      quantity: 15,
      unit: "min",
      notes: null,
      payload_json: {},
    },
  ],
  total: 2,
};

function renderHistoryView() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <HistoryView asOfDate="2026-12-26" />
    </QueryClientProvider>,
  );
}

describe("HistoryView", () => {
  beforeEach(() => {
    mockFetchHabits.mockReset();
    mockFetchSessions.mockReset();
    mockFetchHabits.mockResolvedValue(habitsFixture);
  });

  it("renders immutable reverse-chronological session entries with zero edit/delete actions and supports habit filtering", async () => {
    const user = userEvent.setup();
    mockFetchSessions.mockImplementation(async (params) => {
      if (params?.habit_id === "habit-1") {
        return {
          items: [sessionsFixture.items[0] as NonNullable<(typeof sessionsFixture.items)[0]>],
          total: 1,
        };
      }
      return sessionsFixture;
    });

    renderHistoryView();

    expect(await screen.findByText("Great chapter")).toBeInTheDocument();
    expect(screen.getByText("25 pages")).toBeInTheDocument();
    expect(screen.getByText("15 min")).toBeInTheDocument();
    expect(screen.getByText("Archived")).toBeInTheDocument();

    // Immutable audit trail: no edit or delete buttons exist
    expect(screen.queryByRole("button", { name: /edit|delete|remove/i })).toBeNull();

    // Filter by specific habit
    await user.selectOptions(screen.getByLabelText(/filter by habit/i), "habit-1");

    await waitFor(() => {
      expect(mockFetchSessions).toHaveBeenCalledWith({ habit_id: "habit-1" });
    });
    expect(screen.getByText("1 entry")).toBeInTheDocument();
  });

  it("renders error alert with retry and empty state cleanly", async () => {
    const user = userEvent.setup();
    mockFetchSessions
      .mockRejectedValueOnce(new ApiError("History query failed", 500))
      .mockResolvedValueOnce({ items: [], total: 0 });

    renderHistoryView();

    expect(await screen.findByRole("alert")).toHaveTextContent(/history query failed/i);
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText(/no sessions logged yet/i)).toBeInTheDocument();
  });
});
