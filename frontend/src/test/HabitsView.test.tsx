import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FetchHabitsParams,
  Habit,
  HabitCreate,
  HabitListResponse,
  HabitUpdate,
} from "../api/client";
import { HabitsView } from "../features/habits/HabitsView";

const mockFetchHabits = vi.fn<(params?: FetchHabitsParams) => Promise<HabitListResponse>>();
const mockCreateHabit = vi.fn<(body: HabitCreate) => Promise<Habit>>();
const mockUpdateHabit = vi.fn<(habitId: string, body: HabitUpdate) => Promise<Habit>>();
const mockArchiveHabit = vi.fn<(habitId: string) => Promise<Habit>>();
const mockRestoreHabit = vi.fn<(habitId: string) => Promise<Habit>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchHabits: (params?: FetchHabitsParams) => mockFetchHabits(params),
    createHabit: (body: HabitCreate) => mockCreateHabit(body),
    updateHabit: (habitId: string, body: HabitUpdate) => mockUpdateHabit(habitId, body),
    archiveHabit: (habitId: string) => mockArchiveHabit(habitId),
    restoreHabit: (habitId: string) => mockRestoreHabit(habitId),
  };
});

const activeHabit: Habit = {
  id: "habit-1",
  name: "Kettlebell Practice",
  description: "Swings and get-ups",
  domain: "kettlebell",
  frequency_type: "weekly_days",
  target_weekdays: [1, 3, 5],
  target_value: 100,
  unit: "reps",
  config_json: {},
  is_archived: false,
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-20T08:00:00Z",
  streak: {
    current_streak: 4,
    longest_streak: 6,
    completed_today: false,
    total_sessions: 10,
    last_completed_date: "2026-12-25",
  },
};

const archivedHabit: Habit = {
  ...activeHabit,
  id: "habit-2",
  name: "Old Stretching",
  domain: "generic",
  frequency_type: "daily",
  target_weekdays: null,
  target_value: null,
  unit: null,
  is_archived: true,
};

function renderHabitsView() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <HabitsView asOfDate="2026-12-26" />
    </QueryClientProvider>,
  );
}

describe("HabitsView", () => {
  beforeEach(() => {
    mockFetchHabits.mockReset();
    mockCreateHabit.mockReset();
    mockUpdateHabit.mockReset();
    mockArchiveHabit.mockReset();
    mockRestoreHabit.mockReset();
  });

  it("renders habits with schedule, target, and streak metadata and supports creating a weekly habit", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [activeHabit], total: 1 });
    mockCreateHabit.mockResolvedValue({
      ...activeHabit,
      id: "habit-new",
      name: "Evening Reading",
      domain: "reading",
      target_weekdays: [2, 4],
    });

    renderHabitsView();

    expect(await screen.findByText("Kettlebell Practice")).toBeInTheDocument();
    expect(screen.getByText("Mon, Wed, Fri")).toBeInTheDocument();
    expect(screen.getByText("Target: 100 reps")).toBeInTheDocument();
    expect(screen.getByText("4d streak")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /new habit/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^name$/i), "Evening Reading");
    await user.selectOptions(screen.getByLabelText(/domain/i), "reading");
    await user.selectOptions(screen.getByLabelText(/schedule/i), "weekly_days");

    // Submitting without weekdays shows validation error
    await user.click(screen.getByRole("button", { name: /create habit/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/select at least one weekday/i);
    expect(mockCreateHabit).not.toHaveBeenCalled();

    // Select Tuesday & Thursday and submit
    await user.click(screen.getByRole("button", { name: "Tuesday" }));
    await user.click(screen.getByRole("button", { name: "Thursday" }));
    await user.click(screen.getByRole("button", { name: /create habit/i }));

    await waitFor(() => {
      expect(mockCreateHabit).toHaveBeenCalledWith({
        name: "Evening Reading",
        description: null,
        domain: "reading",
        frequency_type: "weekly_days",
        target_weekdays: [2, 4],
        target_value: null,
        unit: null,
      });
    });
  });

  it("supports editing, archiving, toggling archived visibility, and restoring habits", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockImplementation(async (params) => {
      if (params?.include_archived) {
        return { items: [activeHabit, archivedHabit], total: 2 };
      }
      return { items: [activeHabit], total: 1 };
    });
    mockUpdateHabit.mockResolvedValue({ ...activeHabit, name: "Kettlebell Heavy" });
    mockArchiveHabit.mockResolvedValue({ ...activeHabit, is_archived: true });
    mockRestoreHabit.mockResolvedValue({ ...archivedHabit, is_archived: false });

    renderHabitsView();

    expect(await screen.findByText("Kettlebell Practice")).toBeInTheDocument();

    // Edit active habit
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const nameInput = await screen.findByLabelText(/^name$/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Kettlebell Heavy");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateHabit).toHaveBeenCalledWith("habit-1", {
        name: "Kettlebell Heavy",
        description: "Swings and get-ups",
        domain: "kettlebell",
        frequency_type: "weekly_days",
        target_weekdays: [1, 3, 5],
        target_value: 100,
        unit: "reps",
      });
    });

    // Archive active habit
    await user.click(screen.getByRole("button", { name: /^archive$/i }));
    await waitFor(() => {
      expect(mockArchiveHabit).toHaveBeenCalledWith("habit-1");
    });

    // Toggle include archived and restore archived habit
    await user.click(screen.getByLabelText(/include archived/i));
    expect(await screen.findByText("Old Stretching")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^restore$/i }));
    await waitFor(() => {
      expect(mockRestoreHabit).toHaveBeenCalledWith("habit-2");
    });
  });
});
