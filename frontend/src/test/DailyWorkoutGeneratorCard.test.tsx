import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FetchDailyKettlebellWorkoutParams,
  GeneratedDailyWorkout,
  Habit,
  RoutineCreate,
  RoutineDetail,
} from "../api/client";
import { DailyWorkoutGeneratorCard } from "../features/routines/DailyWorkoutGeneratorCard";

const mockFetchDailyWorkout =
  vi.fn<(params?: FetchDailyKettlebellWorkoutParams) => Promise<GeneratedDailyWorkout>>();
const mockCreateRoutine = vi.fn<(body: RoutineCreate) => Promise<RoutineDetail>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchDailyKettlebellWorkout: (params?: FetchDailyKettlebellWorkoutParams) =>
      mockFetchDailyWorkout(params),
    createRoutine: (body: RoutineCreate) => mockCreateRoutine(body),
  };
});

const kbHabit: Habit = {
  id: "habit-kb-1",
  name: "Kettlebell Training",
  description: null,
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
    longest_streak: 4,
    completed_today: false,
    total_sessions: 3,
    last_completed_date: "2026-12-26",
  },
};

function makeDailyWorkout(
  durationMinutes = 15,
  weightUnit: "kg" | "lb" = "kg",
): GeneratedDailyWorkout {
  return {
    workout_key: `kb-daily-2026-12-27-${durationMinutes}m`,
    local_date: "2026-12-27",
    duration_minutes: durationMinutes,
    estimated_duration_minutes: durationMinutes,
    focus_slug: "hinge_power",
    focus_title: "Hinge & Power",
    name: `Daily Kettlebell — Hinge & Power (${durationMinutes} min)`,
    description: "Posterior-chain power and crisp hip hinge conditioning.",
    weight_unit: weightUnit,
    exercises: [
      {
        position: 0,
        name: "Two-Hand Kettlebell Swing",
        animation_key: "two_hand_swing",
        movement_pattern: "hinge",
        target_sets: 4,
        target_reps: 15,
        target_weight: weightUnit === "lb" ? 35 : 16,
        weight_unit: weightUnit,
        estimated_minutes: 5,
        form_cues: ["Hinge cleanly at the hips.", "Snap hips forward to chest height."],
      },
      {
        position: 1,
        name: "Goblet Squat",
        animation_key: "goblet_squat",
        movement_pattern: "squat",
        target_sets: 3,
        target_reps: 10,
        target_weight: weightUnit === "lb" ? 35 : 16,
        weight_unit: weightUnit,
        estimated_minutes: 3.8,
        form_cues: ["Hold bell tight at chest height.", "Sit between your heels."],
      },
    ],
  };
}

function renderCard(options?: {
  kettlebellHabits?: Habit[];
  onStartDailyWorkout?: ReturnType<typeof vi.fn>;
  onNavigateToHabits?: ReturnType<typeof vi.fn>;
  onSavedAsRoutine?: ReturnType<typeof vi.fn>;
}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const onStartDailyWorkout = options?.onStartDailyWorkout ?? vi.fn();
  const onNavigateToHabits = options?.onNavigateToHabits ?? vi.fn();
  const onSavedAsRoutine = options?.onSavedAsRoutine ?? vi.fn();

  return {
    onStartDailyWorkout,
    onNavigateToHabits,
    onSavedAsRoutine,
    ...render(
      <QueryClientProvider client={queryClient}>
        <DailyWorkoutGeneratorCard
          asOfDate="2026-12-27"
          kettlebellHabits={options?.kettlebellHabits ?? [kbHabit]}
          onStartDailyWorkout={onStartDailyWorkout}
          onNavigateToHabits={onNavigateToHabits}
          onSavedAsRoutine={onSavedAsRoutine}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("DailyWorkoutGeneratorCard", () => {
  beforeEach(() => {
    mockFetchDailyWorkout.mockReset();
    mockCreateRoutine.mockReset();
  });

  it("loads default 15 min workout, switches presets and lb unit, and validates duration bounds", async () => {
    const user = userEvent.setup();
    mockFetchDailyWorkout.mockImplementation(async (params) =>
      makeDailyWorkout(params?.duration_minutes ?? 15, params?.weight_unit ?? "kg"),
    );

    const { container } = renderCard();

    expect(
      await screen.findByText("Daily Kettlebell — Hinge & Power (15 min)"),
    ).toBeInTheDocument();
    expect(screen.getByText("1. Two-Hand Kettlebell Swing")).toBeInTheDocument();
    expect(screen.getByText("4 × 15 @ 16 kg")).toBeInTheDocument();

    // Tap 30 min preset
    await user.click(screen.getByRole("button", { name: "30 min" }));
    expect(
      await screen.findByText("Daily Kettlebell — Hinge & Power (30 min)"),
    ).toBeInTheDocument();

    // Toggle to lb
    await user.click(screen.getByRole("button", { name: "lb" }));
    expect(await screen.findByText("4 × 15 @ 35 lb")).toBeInTheDocument();

    // Enter invalid out-of-range duration (65) -> shows inline alert and disables actions
    const input = screen.getByLabelText(/workout duration \(minutes\)/i);
    await user.clear(input);
    await user.type(input, "65");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /enter a whole number between 5 and 60 minutes/i,
    );
    expect(screen.getByRole("button", { name: /start guided workout/i })).toBeDisabled();

    // Verify zero banned copy/jargon
    expect(container.textContent).not.toMatch(/immutable\s+session\/log/i);
    expect(container.textContent).not.toMatch(/\bxp\b/i);
  });

  it("launches guided workout and saves generated workout as a Routine preserving animation_key", async () => {
    const user = userEvent.setup();
    const daily20 = makeDailyWorkout(20, "kg");
    mockFetchDailyWorkout.mockResolvedValue(daily20);
    mockCreateRoutine.mockResolvedValue({
      id: "routine-saved-1",
      habit_id: "habit-kb-1",
      habit_name: "Kettlebell Training",
      name: daily20.name,
      description: daily20.description,
      default_weight_unit: "kg",
      is_archived: false,
      total_completions: 0,
      last_completed_date: null,
      created_at: "2026-12-27T12:00:00Z",
      updated_at: "2026-12-27T12:00:00Z",
      exercises: [],
      previous_session: null,
    });

    const { onStartDailyWorkout, onSavedAsRoutine } = renderCard();

    expect(
      await screen.findByText("Daily Kettlebell — Hinge & Power (20 min)"),
    ).toBeInTheDocument();

    // Save as Routine preserves animation_key on each exercise
    await user.click(screen.getByRole("button", { name: /save as routine/i }));
    await waitFor(() => {
      expect(mockCreateRoutine).toHaveBeenCalledWith({
        habit_id: "habit-kb-1",
        name: daily20.name,
        description: daily20.description,
        default_weight_unit: "kg",
        exercises: [
          {
            name: "Two-Hand Kettlebell Swing",
            target_sets: 4,
            target_reps: 15,
            target_weight: 16,
            weight_unit: "kg",
            animation_key: "two_hand_swing",
            notes: "Hinge cleanly at the hips.",
          },
          {
            name: "Goblet Squat",
            target_sets: 3,
            target_reps: 10,
            target_weight: 16,
            weight_unit: "kg",
            animation_key: "goblet_squat",
            notes: "Hold bell tight at chest height.",
          },
        ],
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    await user.click(screen.getByRole("button", { name: /view templates/i }));
    expect(onSavedAsRoutine).toHaveBeenCalledTimes(1);

    // Start Guided Workout calls handler with workout and habitId
    await user.click(screen.getByRole("button", { name: /start guided workout/i }));
    expect(onStartDailyWorkout).toHaveBeenCalledWith(daily20, "habit-kb-1");
  });

  it("guides user to create a Kettlebell habit when none exists and handles fetch errors with retry", async () => {
    const user = userEvent.setup();
    mockFetchDailyWorkout
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(makeDailyWorkout(15, "kg"));

    const { onNavigateToHabits } = renderCard({ kettlebellHabits: [] });

    expect(await screen.findByText(/unable to generate daily workout/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(
      await screen.findByText("Daily Kettlebell — Hinge & Power (15 min)"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start guided workout/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /create kettlebell habit/i }));
    expect(onNavigateToHabits).toHaveBeenCalledTimes(1);
  });
});
