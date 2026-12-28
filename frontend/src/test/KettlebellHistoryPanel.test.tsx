import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type FetchKettlebellHistoryParams,
  type KettlebellHistoryResponse,
} from "../api/client";
import { KettlebellHistoryPanel } from "../features/routines/KettlebellHistoryPanel";

const mockFetchKettlebellHistory =
  vi.fn<(params?: FetchKettlebellHistoryParams) => Promise<KettlebellHistoryResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchKettlebellHistory: (params?: FetchKettlebellHistoryParams) =>
      mockFetchKettlebellHistory(params),
  };
});

const trendPoint1Kg = {
  session_id: "sess-1",
  local_date: "2026-12-25",
  routine_id: "routine-1",
  routine_name: "Simple & Sinister",
  session_volume: 480,
  cumulative_volume: 480,
  total_reps: 20,
  total_sets: 2,
};

const trendPoint2Kg = {
  session_id: "sess-2",
  local_date: "2026-12-26",
  routine_id: "routine-1",
  routine_name: "Simple & Sinister",
  session_volume: 240,
  cumulative_volume: 720,
  total_reps: 10,
  total_sets: 1,
};

const workoutItemKg: KettlebellHistoryResponse["items"][number] = {
  session_id: "sess-2",
  habit_id: "habit-kb-1",
  habit_name: "Kettlebell Practice",
  routine_id: "routine-1",
  routine_name: "Simple & Sinister",
  source: "routine",
  duration_minutes: null,
  local_date: "2026-12-26",
  logged_at: "2026-12-26T12:00:00Z",
  notes: "Solid power",
  total_sets: 1,
  total_reps: 10,
  total_volume_kg: 240,
  total_volume_lb: 529.11,
  display_unit: "kg",
  display_volume: 240,
  exercises: [
    {
      name: "Two-Hand Swings",
      routine_exercise_id: "ex-1",
      notes: null,
      sets: [
        {
          set_number: 1,
          reps: 10,
          weight: 24,
          weight_unit: "kg",
          volume_kg: 240,
          volume_lb: 529.11,
        },
      ],
      total_sets: 1,
      total_reps: 10,
      total_volume_kg: 240,
      total_volume_lb: 529.11,
    },
  ],
};

const historyKg: KettlebellHistoryResponse = {
  display_unit: "kg",
  total_sessions: 2,
  total_sets: 3,
  total_reps: 30,
  cumulative_volume: 720,
  cumulative_volume_kg: 720,
  cumulative_volume_lb: 1587.33,
  trend_points: [trendPoint1Kg, trendPoint2Kg],
  items: [workoutItemKg],
};

const historyLb: KettlebellHistoryResponse = {
  ...historyKg,
  display_unit: "lb",
  cumulative_volume: 1587.33,
  trend_points: [
    {
      ...trendPoint1Kg,
      session_volume: 1058.22,
      cumulative_volume: 1058.22,
    },
    {
      ...trendPoint2Kg,
      session_volume: 529.11,
      cumulative_volume: 1587.33,
    },
  ],
  items: [
    {
      ...workoutItemKg,
      display_unit: "lb",
      display_volume: 529.11,
    },
  ],
};

function renderHistoryPanel() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <KettlebellHistoryPanel />
    </QueryClientProvider>,
  );
}

describe("KettlebellHistoryPanel", () => {
  beforeEach(() => {
    mockFetchKettlebellHistory.mockReset();
  });

  it("renders server-computed volume trends, refetches on kg/lb toggle, and exposes zero edit/delete actions", async () => {
    const user = userEvent.setup();
    mockFetchKettlebellHistory.mockImplementation(async (params) => {
      if (params?.display_unit === "lb") {
        return historyLb;
      }
      return historyKg;
    });

    renderHistoryPanel();

    expect(await screen.findByText("720 kg")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("Two-Hand Swings")).toBeInTheDocument();
    expect(screen.getByText("Set 1: 10 × 24 kg")).toBeInTheDocument();
    expect(screen.getByText("Solid power")).toBeInTheDocument();

    // Immutable logs: zero edit or delete buttons
    expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();

    // Toggle to lb -> triggers server refetch with display_unit="lb"
    await user.click(screen.getByRole("button", { name: "lb" }));

    await waitFor(() => {
      expect(mockFetchKettlebellHistory).toHaveBeenCalledWith({ display_unit: "lb" });
    });
    expect(await screen.findByText("1587.33 lb")).toBeInTheDocument();
    expect(screen.getByText("529.11 lb")).toBeInTheDocument();
  });

  it("renders clean empty state when no workouts are recorded", async () => {
    mockFetchKettlebellHistory.mockResolvedValue({
      display_unit: "kg",
      total_sessions: 0,
      total_sets: 0,
      total_reps: 0,
      cumulative_volume: 0,
      cumulative_volume_kg: 0,
      cumulative_volume_lb: 0,
      trend_points: [],
      items: [],
    });

    renderHistoryPanel();

    expect(await screen.findByText(/no kettlebell workouts logged yet/i)).toBeInTheDocument();
  });

  it("renders accessible error alert and retries cleanly on failure", async () => {
    const user = userEvent.setup();
    mockFetchKettlebellHistory
      .mockRejectedValueOnce(new ApiError("History unavailable", 500))
      .mockResolvedValueOnce(historyKg);

    renderHistoryPanel();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/history unavailable/i);

    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("720 kg")).toBeInTheDocument();
  });

  it("displays Daily Workout badge and duration_minutes for generated daily workouts", async () => {
    mockFetchKettlebellHistory.mockResolvedValue({
      ...historyKg,
      items: [
        {
          ...workoutItemKg,
          session_id: "sess-daily",
          routine_id: null,
          routine_name: "Daily Kettlebell — Hinge & Power (20 min)",
          source: "daily_generated",
          duration_minutes: 20,
        },
      ],
    });

    renderHistoryPanel();

    expect(
      await screen.findByText("Daily Kettlebell — Hinge & Power (20 min)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Daily Workout")).toBeInTheDocument();
    expect(screen.getByText(/10 reps · 20 min/)).toBeInTheDocument();
  });
});
