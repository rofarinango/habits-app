import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FetchHabitsParams,
  FetchRoutinesParams,
  Habit,
  HabitListResponse,
  KettlebellExerciseCatalogResponse,
  Routine,
  RoutineCreate,
  RoutineDetail,
  RoutineListResponse,
  RoutineUpdate,
} from "../api/client";
import { RoutinesView } from "../features/routines/RoutinesView";

const mockFetchHabits = vi.fn<(params?: FetchHabitsParams) => Promise<HabitListResponse>>();
const mockFetchRoutines = vi.fn<(params?: FetchRoutinesParams) => Promise<RoutineListResponse>>();
const mockFetchKettlebellExercises = vi.fn<() => Promise<KettlebellExerciseCatalogResponse>>();
const mockCreateRoutine = vi.fn<(body: RoutineCreate) => Promise<RoutineDetail>>();
const mockUpdateRoutine =
  vi.fn<(routineId: string, body: RoutineUpdate) => Promise<RoutineDetail>>();
const mockArchiveRoutine = vi.fn<(routineId: string) => Promise<RoutineDetail>>();
const mockRestoreRoutine = vi.fn<(routineId: string) => Promise<RoutineDetail>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchHabits: (params?: FetchHabitsParams) => mockFetchHabits(params),
    fetchRoutines: (params?: FetchRoutinesParams) => mockFetchRoutines(params),
    fetchKettlebellExercises: () => mockFetchKettlebellExercises(),
    createRoutine: (body: RoutineCreate) => mockCreateRoutine(body),
    updateRoutine: (routineId: string, body: RoutineUpdate) => mockUpdateRoutine(routineId, body),
    archiveRoutine: (routineId: string) => mockArchiveRoutine(routineId),
    restoreRoutine: (routineId: string) => mockRestoreRoutine(routineId),
  };
});

const kbHabit: Habit = {
  id: "habit-kb-1",
  name: "Kettlebell Practice",
  description: "Swings and get-ups",
  domain: "kettlebell",
  frequency_type: "daily",
  target_weekdays: null,
  target_value: null,
  unit: null,
  config_json: {},
  is_archived: false,
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-20T08:00:00Z",
  streak: {
    current_streak: 2,
    longest_streak: 5,
    completed_today: false,
    total_sessions: 3,
    last_completed_date: "2026-12-25",
  },
};

const activeRoutine: Routine = {
  id: "routine-1",
  habit_id: "habit-kb-1",
  habit_name: "Kettlebell Practice",
  name: "Simple & Sinister",
  description: "Swings and Turkish Get-Ups",
  default_weight_unit: "kg",
  is_archived: false,
  total_completions: 3,
  last_completed_date: "2026-12-25",
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-20T08:00:00Z",
  exercises: [
    {
      id: "ex-1",
      position: 0,
      name: "Two-Hand Swings",
      target_sets: 5,
      target_reps: 10,
      target_weight: 24,
      weight_unit: "kg",
      notes: "Crisp hip hinge",
    },
    {
      id: "ex-2",
      position: 1,
      name: "Turkish Get-Up",
      target_sets: 5,
      target_reps: 1,
      target_weight: 16,
      weight_unit: "kg",
      notes: null,
    },
  ],
};

const archivedRoutine: Routine = {
  ...activeRoutine,
  id: "routine-2",
  name: "Legacy Armor Building",
  is_archived: true,
  total_completions: 1,
};

function renderRoutinesView(onNavigateToHabits = vi.fn()) {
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
        <RoutinesView asOfDate="2026-12-26" onNavigateToHabits={onNavigateToHabits} />
      </QueryClientProvider>,
    ),
  };
}

describe("RoutinesView", () => {
  beforeEach(() => {
    mockFetchHabits.mockReset();
    mockFetchRoutines.mockReset();
    mockFetchKettlebellExercises.mockReset();
    mockFetchKettlebellExercises.mockResolvedValue({ items: [], total: 0 });
    mockCreateRoutine.mockReset();
    mockUpdateRoutine.mockReset();
    mockArchiveRoutine.mockReset();
    mockRestoreRoutine.mockReset();
  });

  it("renders Routine templates, ordered exercises, and supports creating and reordering a 2-exercise Routine", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [kbHabit], total: 1 });
    mockFetchRoutines.mockResolvedValue({ items: [activeRoutine], total: 1 });
    mockCreateRoutine.mockResolvedValue({ ...activeRoutine, previous_session: null });

    renderRoutinesView();

    expect(await screen.findByText("Simple & Sinister")).toBeInTheDocument();
    expect(screen.getByText("1. Two-Hand Swings")).toBeInTheDocument();
    expect(screen.getByText("5 × 10 @ 24 kg")).toBeInTheDocument();
    expect(screen.getByText("2. Turkish Get-Up")).toBeInTheDocument();
    expect(screen.getByText(/3 completions · Last on 2026-12-25/)).toBeInTheDocument();

    // Open New Routine dialog
    await user.click(screen.getByRole("button", { name: /new routine/i }));
    const dialog = await screen.findByRole("dialog");

    // Validation blocks blank name
    await user.click(within(dialog).getByRole("button", { name: /create routine/i }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/routine name is required/i);
    expect(mockCreateRoutine).not.toHaveBeenCalled();

    // Fill name, remove the only exercise -> validation blocks zero exercises
    await user.type(within(dialog).getByLabelText(/routine name/i), "Power Kettlebell");
    await user.click(within(dialog).getByRole("button", { name: /remove exercise 1/i }));
    await user.click(within(dialog).getByRole("button", { name: /create routine/i }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      /add at least one exercise/i,
    );

    // Add 2 exercises and reorder Exercise 2 above Exercise 1
    await user.click(within(dialog).getByRole("button", { name: /add exercise/i }));
    await user.click(within(dialog).getByRole("button", { name: /add exercise/i }));

    await user.type(within(dialog).getByLabelText(/exercise 1 name/i), "Goblet Squat");
    await user.type(within(dialog).getByLabelText(/exercise 2 name/i), "Clean & Press");

    const [sets0, sets1] = within(dialog).getAllByLabelText(/^sets$/i);
    const [reps0, reps1] = within(dialog).getAllByLabelText(/^reps$/i);
    const [weight0, weight1] = within(dialog).getAllByLabelText(/^weight$/i);
    const [, unit1] = within(dialog).getAllByLabelText(/^unit$/i);

    if (!sets0 || !sets1 || !reps0 || !reps1 || !weight0 || !weight1 || !unit1) {
      throw new Error("Expected exercise input controls for both exercises.");
    }

    await user.clear(sets0);
    await user.type(sets0, "4");
    await user.clear(reps0);
    await user.type(reps0, "8");
    await user.clear(weight0);
    await user.type(weight0, "24");

    await user.clear(sets1);
    await user.type(sets1, "3");
    await user.clear(reps1);
    await user.type(reps1, "5");
    await user.clear(weight1);
    await user.type(weight1, "53");
    await user.selectOptions(unit1, "lb");

    // Move Exercise 2 up so Clean & Press comes first
    await user.click(within(dialog).getByRole("button", { name: /move exercise 2 up/i }));

    await user.click(within(dialog).getByRole("button", { name: /create routine/i }));

    await waitFor(() => {
      expect(mockCreateRoutine).toHaveBeenCalledWith({
        habit_id: "habit-kb-1",
        name: "Power Kettlebell",
        description: null,
        default_weight_unit: "kg",
        exercises: [
          {
            name: "Clean & Press",
            target_sets: 3,
            target_reps: 5,
            target_weight: 53,
            weight_unit: "lb",
            notes: null,
          },
          {
            name: "Goblet Squat",
            target_sets: 4,
            target_reps: 8,
            target_weight: 24,
            weight_unit: "kg",
            notes: null,
          },
        ],
      });
    });
  });

  it("supports editing, archiving, toggling archived visibility, and restoring routines", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [kbHabit], total: 1 });
    mockFetchRoutines.mockImplementation(async (params) => {
      if (params?.include_archived) {
        return { items: [activeRoutine, archivedRoutine], total: 2 };
      }
      return { items: [activeRoutine], total: 1 };
    });
    mockUpdateRoutine.mockResolvedValue({
      ...activeRoutine,
      name: "Simple & Sinister Heavy",
      previous_session: null,
    });
    mockArchiveRoutine.mockResolvedValue({
      ...activeRoutine,
      is_archived: true,
      previous_session: null,
    });
    mockRestoreRoutine.mockResolvedValue({
      ...archivedRoutine,
      is_archived: false,
      previous_session: null,
    });

    renderRoutinesView();

    expect(await screen.findByText("Simple & Sinister")).toBeInTheDocument();

    // Edit routine and move Exercise 1 down
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const dialog = await screen.findByRole("dialog");
    const nameInput = within(dialog).getByLabelText(/routine name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Simple & Sinister Heavy");
    await user.click(within(dialog).getByRole("button", { name: /move exercise 1 down/i }));
    await user.click(within(dialog).getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateRoutine).toHaveBeenCalledWith("routine-1", {
        name: "Simple & Sinister Heavy",
        description: "Swings and Turkish Get-Ups",
        default_weight_unit: "kg",
        exercises: [
          {
            name: "Turkish Get-Up",
            target_sets: 5,
            target_reps: 1,
            target_weight: 16,
            weight_unit: "kg",
            notes: null,
          },
          {
            name: "Two-Hand Swings",
            target_sets: 5,
            target_reps: 10,
            target_weight: 24,
            weight_unit: "kg",
            notes: "Crisp hip hinge",
          },
        ],
      });
    });

    // Archive active routine
    await user.click(screen.getByRole("button", { name: /^archive$/i }));
    await waitFor(() => {
      expect(mockArchiveRoutine).toHaveBeenCalledWith("routine-1");
    });

    // Toggle include archived and restore archived routine
    await user.click(screen.getByLabelText(/include archived/i));
    expect(await screen.findByText("Legacy Armor Building")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^restore$/i }));
    await waitFor(() => {
      expect(mockRestoreRoutine).toHaveBeenCalledWith("routine-2");
    });
  });

  it("guides the user to create a Kettlebell Habit when none exists yet", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [], total: 0 });
    mockFetchRoutines.mockResolvedValue({ items: [], total: 0 });

    const { onNavigateToHabits } = renderRoutinesView();

    expect(await screen.findByText(/create a kettlebell habit first/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /create kettlebell habit/i }));
    expect(onNavigateToHabits).toHaveBeenCalledTimes(1);
  });

  it("allows selecting a curated guided exercise from the catalog in RoutineFormDialog", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [kbHabit], total: 1 });
    mockFetchRoutines.mockResolvedValue({ items: [], total: 0 });
    mockFetchKettlebellExercises.mockResolvedValue({
      total: 1,
      items: [
        {
          animation_key: "goblet_squat",
          name: "Goblet Squat",
          movement_pattern: "squat",
          default_reps: 10,
          default_weight_kg: 16,
          default_weight_lb: 35,
          form_cues: ["Hold bell at chest height."],
        },
      ],
    });
    mockCreateRoutine.mockResolvedValue({ ...activeRoutine, previous_session: null });

    renderRoutinesView();

    await user.click(await screen.findByRole("button", { name: /new routine/i }));
    const dialog = await screen.findByRole("dialog");

    await user.type(within(dialog).getByLabelText(/routine name/i), "Squat Focus");
    const catalogSelect = await within(dialog).findByLabelText(/exercise 1 guided exercise/i);
    await user.selectOptions(catalogSelect, "goblet_squat");

    expect(within(dialog).getByLabelText(/exercise 1 name/i)).toHaveValue("Goblet Squat");

    await user.click(within(dialog).getByRole("button", { name: /create routine/i }));

    await waitFor(() => {
      expect(mockCreateRoutine).toHaveBeenCalledWith({
        habit_id: "habit-kb-1",
        name: "Squat Focus",
        description: null,
        default_weight_unit: "kg",
        exercises: [
          {
            name: "Goblet Squat",
            target_sets: 3,
            target_reps: 10,
            target_weight: 16,
            weight_unit: "kg",
            animation_key: "goblet_squat",
            notes: null,
          },
        ],
      });
    });
  });
});
