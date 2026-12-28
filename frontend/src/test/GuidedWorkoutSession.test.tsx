import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type DailyWorkoutSessionCreate,
  type GeneratedDailyWorkout,
  type RoutineDetail,
  type RoutineSessionCreate,
  type RoutineSessionCreatedResponse,
} from "../api/client";
import { GuidedWorkoutSession } from "../features/routines/GuidedWorkoutSession";

const mockFetchRoutine = vi.fn<(routineId: string) => Promise<RoutineDetail>>();
const mockCompleteRoutineSession =
  vi.fn<
    (
      routineId: string,
      body: RoutineSessionCreate,
      params?: { as_of_date?: string },
    ) => Promise<RoutineSessionCreatedResponse>
  >();
const mockCompleteDailyKettlebellWorkout =
  vi.fn<
    (
      body: DailyWorkoutSessionCreate,
      params?: { as_of_date?: string },
    ) => Promise<RoutineSessionCreatedResponse>
  >();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchRoutine: (routineId: string) => mockFetchRoutine(routineId),
    completeRoutineSession: (
      routineId: string,
      body: RoutineSessionCreate,
      params?: { as_of_date?: string },
    ) => mockCompleteRoutineSession(routineId, body, params),
    completeDailyKettlebellWorkout: (
      body: DailyWorkoutSessionCreate,
      params?: { as_of_date?: string },
    ) => mockCompleteDailyKettlebellWorkout(body, params),
  };
});

const routineWithPrevious: RoutineDetail = {
  id: "routine-1",
  habit_id: "habit-kb-1",
  habit_name: "Kettlebell Practice",
  name: "Simple & Sinister",
  description: "Swings and get-ups",
  default_weight_unit: "kg",
  is_archived: false,
  total_completions: 1,
  last_completed_date: "2026-12-25",
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-20T08:00:00Z",
  exercises: [
    {
      id: "ex-1",
      position: 0,
      name: "Two-Hand Swings",
      target_sets: 2,
      target_reps: 10,
      target_weight: 24,
      weight_unit: "kg",
      notes: "Crisp hip snap",
    },
    {
      id: "ex-2",
      position: 1,
      name: "Turkish Get-Up",
      target_sets: 1,
      target_reps: 2,
      target_weight: 16,
      weight_unit: "kg",
      notes: null,
    },
  ],
  previous_session: {
    session_id: "sess-prev",
    local_date: "2026-12-25",
    logged_at: "2026-12-25T10:00:00Z",
    routine_name: "Simple & Sinister",
    total_volume_kg: 480,
    total_volume_lb: 1058.22,
    exercises: [
      {
        name: "Two-Hand Swings",
        routine_exercise_id: "ex-1",
        sets: [
          { set_number: 1, reps: 10, weight: 24, weight_unit: "kg" },
          { set_number: 2, reps: 10, weight: 24, weight_unit: "kg" },
        ],
        total_reps: 20,
        total_volume_kg: 480,
        total_volume_lb: 1058.22,
      },
    ],
  },
};

const createdResponse: RoutineSessionCreatedResponse = {
  session: {
    id: "sess-new",
    habit_id: "habit-kb-1",
    habit_name: "Kettlebell Practice",
    habit_domain: "kettlebell",
    habit_is_archived: false,
    logged_at: "2026-12-26T15:00:00Z",
    local_date: "2026-12-26",
    quantity: 775.75,
    unit: "kg",
    notes: "Strong lockout",
    payload_json: { kind: "kettlebell_workout", routine_id: "routine-1" },
  },
  workout: {
    session_id: "sess-new",
    habit_id: "habit-kb-1",
    habit_name: "Kettlebell Practice",
    routine_id: "routine-1",
    routine_name: "Simple & Sinister",
    source: "routine",
    duration_minutes: null,
    local_date: "2026-12-26",
    logged_at: "2026-12-26T15:00:00Z",
    notes: "Strong lockout",
    total_sets: 4,
    total_reps: 34,
    total_volume_kg: 775.75,
    total_volume_lb: 1710.24,
    display_unit: "kg",
    display_volume: 775.75,
    exercises: [],
  },
  streak: {
    current_streak: 2,
    longest_streak: 5,
    completed_today: true,
    total_sessions: 4,
    last_completed_date: "2026-12-26",
  },
  newly_unlocked_achievements: [
    {
      key: "first_kettlebell_workout",
      title: "Iron Debut",
      description: "Complete your first guided Kettlebell workout.",
      category: "milestone",
      domain: "kettlebell",
      status: "unlocked",
      current_value: 1,
      target_value: 1,
      unit: "workouts",
      percent_complete: 100,
      unlocked_at: "2026-12-26T15:00:00Z",
    },
  ],
};

function renderGuidedSession(onExit = vi.fn(), onViewHistory = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    onExit,
    onViewHistory,
    ...render(
      <QueryClientProvider client={queryClient}>
        <GuidedWorkoutSession
          routineId="routine-1"
          asOfDate="2026-12-26"
          onExit={onExit}
          onViewHistory={onViewHistory}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("GuidedWorkoutSession", () => {
  beforeEach(() => {
    mockFetchRoutine.mockReset();
    mockCompleteRoutineSession.mockReset();
  });

  it("renders inline previous session, logs sets across steps in kg/lb, and shows server completion summary", async () => {
    const user = userEvent.setup();
    mockFetchRoutine.mockResolvedValue(routineWithPrevious);
    mockCompleteRoutineSession.mockResolvedValue(createdResponse);

    const { onViewHistory } = renderGuidedSession();

    // Exercise 1 displays target and inline Previous Session badges
    expect(await screen.findByText("Two-Hand Swings")).toBeInTheDocument();
    expect(screen.getByText("Exercise 1 of 2")).toBeInTheDocument();
    expect(screen.getByText("Set 1: 10 × 24 kg")).toBeInTheDocument();
    expect(screen.getByText("Set 2: 10 × 24 kg")).toBeInTheDocument();

    // Mark Set 1 done and add a 3rd set with 12 reps
    await user.click(screen.getByRole("button", { name: "Mark set 1 done" }));
    expect(screen.getByText("1 / 2 sets done")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add set/i }));
    const set3Reps = screen.getByLabelText("Set 3 reps");
    await user.clear(set3Reps);
    await user.type(set3Reps, "12");

    // Step to Exercise 2 -> shows First session hint since prev had no TGU
    await user.click(screen.getByRole("button", { name: /next exercise/i }));
    expect(screen.getByText("Turkish Get-Up")).toBeInTheDocument();
    expect(screen.getByText("Exercise 2 of 2")).toBeInTheDocument();
    expect(screen.getByText(/first session for this exercise/i)).toBeInTheDocument();

    // Adjust Exercise 2 weight to 35 lb and add workout notes
    const weightInput = screen.getByLabelText("Set 1 weight");
    await user.clear(weightInput);
    await user.type(weightInput, "35");
    await user.selectOptions(screen.getByLabelText("Set 1 unit"), "lb");
    await user.type(screen.getByLabelText(/workout notes/i), "Strong lockout");

    await user.click(screen.getByRole("button", { name: /finish & save workout/i }));

    await waitFor(() => {
      expect(mockCompleteRoutineSession).toHaveBeenCalledWith(
        "routine-1",
        {
          local_date: "2026-12-26",
          notes: "Strong lockout",
          exercises: [
            {
              name: "Two-Hand Swings",
              routine_exercise_id: "ex-1",
              notes: "Crisp hip snap",
              sets: [
                { reps: 10, weight: 24, weight_unit: "kg" },
                { reps: 10, weight: 24, weight_unit: "kg" },
                { reps: 12, weight: 24, weight_unit: "kg" },
              ],
            },
            {
              name: "Turkish Get-Up",
              routine_exercise_id: "ex-2",
              notes: null,
              sets: [{ reps: 2, weight: 35, weight_unit: "lb" }],
            },
          ],
        },
        { as_of_date: "2026-12-26" },
      );
    });

    // Displays server-computed completion summary & updated streak
    expect(await screen.findByText("Workout Complete")).toBeInTheDocument();
    expect(screen.getByText("775.75 kg")).toBeInTheDocument();
    expect(screen.getByText("1710.24 lb")).toBeInTheDocument();
    expect(screen.getByText("2d streak")).toBeInTheDocument();
    expect(screen.getByText("Iron Debut")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /view workout history/i }));
    expect(onViewHistory).toHaveBeenCalledTimes(1);
  });

  it("surfaces an accessible error alert if saving the workout fails", async () => {
    const user = userEvent.setup();
    mockFetchRoutine.mockResolvedValue({
      ...routineWithPrevious,
      exercises: routineWithPrevious.exercises.slice(0, 1),
      previous_session: null,
    });
    mockCompleteRoutineSession.mockRejectedValue(
      new ApiError("Cannot log a workout for archived routine 'routine-1'.", 409),
    );

    renderGuidedSession();

    expect(await screen.findByText("Two-Hand Swings")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /finish & save workout/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/cannot log a workout for archived routine/i);
  });

  it("renders inline SVG animation for matched custom routine exercises and omits animation for unmatched ones", async () => {
    const user = userEvent.setup();
    mockFetchRoutine.mockResolvedValue({
      ...routineWithPrevious,
      exercises: [
        {
          id: "ex-1",
          position: 0,
          name: "Two-Hand Swings",
          target_sets: 1,
          target_reps: 10,
          target_weight: 16,
          weight_unit: "kg",
          animation_key: "two_hand_swing",
          form_cues: ["Hinge cleanly at the hips."],
          notes: null,
        },
        {
          id: "ex-2",
          position: 1,
          name: "Farmer Carry",
          target_sets: 1,
          target_reps: 1,
          target_weight: 20,
          weight_unit: "kg",
          animation_key: null,
          form_cues: [],
          notes: null,
        },
      ],
      previous_session: null,
    });

    renderGuidedSession();

    // Exercise 1 has animation_key -> inline SVG & cue render
    expect(await screen.findByText("Two-Hand Swings")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /two-hand kettlebell swing form guide/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Hinge cleanly at the hips.")).toBeInTheDocument();

    // Step to Exercise 2 (unmatched) -> animation gracefully omitted
    await user.click(screen.getByRole("button", { name: /next exercise/i }));
    expect(await screen.findByText("Farmer Carry")).toBeInTheDocument();
    expect(screen.queryByTestId("kettlebell-animation-stage")).not.toBeInTheDocument();
  });

  it("executes a generated daily workout with inline SVG animations and logs duration_minutes", async () => {
    const user = userEvent.setup();
    mockCompleteDailyKettlebellWorkout.mockReset();
    mockCompleteDailyKettlebellWorkout.mockResolvedValue({
      ...createdResponse,
      workout: {
        ...createdResponse.workout,
        routine_id: null,
        routine_name: "Daily Kettlebell — Hinge & Power (20 min)",
        source: "daily_generated",
        duration_minutes: 20,
      },
    });

    const dailyWorkout: GeneratedDailyWorkout = {
      workout_key: "kb-daily-2026-12-27-20m",
      local_date: "2026-12-27",
      duration_minutes: 20,
      estimated_duration_minutes: 20,
      focus_slug: "hinge_power",
      focus_title: "Hinge & Power",
      name: "Daily Kettlebell — Hinge & Power (20 min)",
      description: "Posterior-chain power.",
      weight_unit: "kg",
      exercises: [
        {
          position: 0,
          name: "Two-Hand Kettlebell Swing",
          animation_key: "two_hand_swing",
          movement_pattern: "hinge",
          target_sets: 2,
          target_reps: 15,
          target_weight: 16,
          weight_unit: "kg",
          estimated_minutes: 2.5,
          form_cues: ["Hinge cleanly at the hips.", "Snap hips forward."],
        },
      ],
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <GuidedWorkoutSession
          dailyWorkout={dailyWorkout}
          habitId="habit-kb-1"
          habitName="Kettlebell Practice"
          asOfDate="2026-12-27"
          onExit={vi.fn()}
          onViewHistory={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText("Daily Kettlebell — Hinge & Power (20 min)"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /two-hand kettlebell swing form guide/i }),
    ).toBeInTheDocument();

    const durationField = screen.getByLabelText(/workout duration \(minutes\)/i);
    expect(durationField).toHaveValue(20);

    await user.click(screen.getByRole("button", { name: /finish & save workout/i }));

    await waitFor(() => {
      expect(mockCompleteDailyKettlebellWorkout).toHaveBeenCalledWith(
        {
          habit_id: "habit-kb-1",
          duration_minutes: 20,
          workout_name: "Daily Kettlebell — Hinge & Power (20 min)",
          workout_key: "kb-daily-2026-12-27-20m",
          weight_unit: "kg",
          local_date: "2026-12-27",
          notes: null,
          exercises: [
            {
              name: "Two-Hand Kettlebell Swing",
              routine_exercise_id: null,
              notes: null,
              sets: [
                { reps: 15, weight: 16, weight_unit: "kg" },
                { reps: 15, weight: 16, weight_unit: "kg" },
              ],
            },
          ],
        },
        { as_of_date: "2026-12-27" },
      );
    });

    expect(await screen.findByText("Workout Complete")).toBeInTheDocument();
    expect(screen.getByText(/20 min/)).toBeInTheDocument();
    expect(screen.getByText("Iron Debut")).toBeInTheDocument();
  });
});
