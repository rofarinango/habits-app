import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  History,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import type {
  GeneratedDailyWorkout,
  PreviousExercisePerformance,
  RoutineDetail,
  RoutineSessionCreatedResponse,
  WeightUnit,
  WorkoutExerciseCreate,
} from "../../api/client";
import {
  useCompleteDailyWorkoutSessionMutation,
  useCompleteRoutineSessionMutation,
  useRoutineQuery,
} from "../../api/queries";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/utils";
import { AchievementUnlockBanner } from "../achievements/AchievementUnlockBanner";
import { KettlebellExerciseAnimation } from "./animations/KettlebellExerciseAnimation";

interface PerformedSetDraft {
  key: string;
  reps: string;
  weight: string;
  weightUnit: WeightUnit;
  done: boolean;
}

interface PerformedExerciseDraft {
  routineExerciseId: string | null;
  name: string;
  animationKey: string | null;
  formCues: string[];
  notes: string | null;
  targetSets: number;
  targetReps: number;
  targetWeight: number;
  targetWeightUnit: WeightUnit;
  sets: PerformedSetDraft[];
}

export interface GuidedWorkoutSessionProps {
  routineId?: string;
  dailyWorkout?: GeneratedDailyWorkout;
  habitId?: string;
  habitName?: string;
  asOfDate: string;
  onExit: () => void;
  onViewHistory: () => void;
  onNavigateToAchievements?: () => void;
}

let setDraftCounter = 0;

function nextSetDraftKey(): string {
  setDraftCounter += 1;
  return `kb-set-${setDraftCounter}`;
}

function buildInitialExercises(routine: RoutineDetail): PerformedExerciseDraft[] {
  return routine.exercises.map((ex) => ({
    routineExerciseId: ex.id,
    name: ex.name,
    animationKey: ex.animation_key ?? null,
    formCues: ex.form_cues ?? [],
    notes: ex.notes,
    targetSets: ex.target_sets,
    targetReps: ex.target_reps,
    targetWeight: ex.target_weight,
    targetWeightUnit: ex.weight_unit,
    sets: Array.from({ length: ex.target_sets }, () => ({
      key: nextSetDraftKey(),
      reps: String(ex.target_reps),
      weight: String(ex.target_weight),
      weightUnit: ex.weight_unit,
      done: false,
    })),
  }));
}

function buildExercisesFromDailyWorkout(workout: GeneratedDailyWorkout): PerformedExerciseDraft[] {
  return workout.exercises.map((ex) => ({
    routineExerciseId: null,
    name: ex.name,
    animationKey: ex.animation_key,
    formCues: ex.form_cues,
    notes: null,
    targetSets: ex.target_sets,
    targetReps: ex.target_reps,
    targetWeight: ex.target_weight,
    targetWeightUnit: ex.weight_unit,
    sets: Array.from({ length: ex.target_sets }, () => ({
      key: nextSetDraftKey(),
      reps: String(ex.target_reps),
      weight: String(ex.target_weight),
      weightUnit: ex.weight_unit,
      done: false,
    })),
  }));
}

function findPreviousExercise(
  routine: RoutineDetail,
  exercise: PerformedExerciseDraft,
): PreviousExercisePerformance | null {
  const previous = routine.previous_session;
  if (!previous) {
    return null;
  }
  const byId = previous.exercises.find(
    (item) =>
      item.routine_exercise_id !== null && item.routine_exercise_id === exercise.routineExerciseId,
  );
  if (byId) {
    return byId;
  }
  const normalizedName = exercise.name.trim().toLowerCase();
  return (
    previous.exercises.find((item) => item.name.trim().toLowerCase() === normalizedName) ?? null
  );
}

export function GuidedWorkoutSession({
  routineId,
  dailyWorkout,
  habitId,
  habitName,
  asOfDate,
  onExit,
  onViewHistory,
  onNavigateToAchievements,
}: GuidedWorkoutSessionProps) {
  const isDailyMode = Boolean(dailyWorkout);
  const notesId = useId();
  const durationId = useId();
  const routineQuery = useRoutineQuery(isDailyMode ? null : routineId);
  const completeMutation = useCompleteRoutineSessionMutation(asOfDate);
  const completeDailyMutation = useCompleteDailyWorkoutSessionMutation(asOfDate);

  const [initializedSourceKey, setInitializedSourceKey] = useState<string | null>(null);
  const [exercises, setExercises] = useState<PerformedExerciseDraft[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [durationMinutesInput, setDurationMinutesInput] = useState("");
  const [workoutNotes, setWorkoutNotes] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [completedResult, setCompletedResult] = useState<RoutineSessionCreatedResponse | null>(
    null,
  );

  useEffect(() => {
    if (dailyWorkout) {
      const sourceKey = `daily:${dailyWorkout.workout_key}:${dailyWorkout.weight_unit}`;
      if (initializedSourceKey === sourceKey) {
        return;
      }
      setExercises(buildExercisesFromDailyWorkout(dailyWorkout));
      setInitializedSourceKey(sourceKey);
      setStepIndex(0);
      setDurationMinutesInput(String(dailyWorkout.duration_minutes));
      setWorkoutNotes("");
      setValidationError(null);
      setCompletedResult(null);
      completeDailyMutation.reset();
      return;
    }

    const routine = routineQuery.data;
    if (!routine) {
      return;
    }
    const sourceKey = `routine:${routine.id}`;
    if (initializedSourceKey === sourceKey) {
      return;
    }
    setExercises(buildInitialExercises(routine));
    setInitializedSourceKey(sourceKey);
    setStepIndex(0);
    setDurationMinutesInput("");
    setWorkoutNotes("");
    setValidationError(null);
    setCompletedResult(null);
    completeMutation.reset();
  }, [
    dailyWorkout,
    routineQuery.data,
    initializedSourceKey,
    completeMutation.reset,
    completeDailyMutation.reset,
  ]);

  function updateSet(exerciseIndex: number, setIndex: number, patch: Partial<PerformedSetDraft>) {
    setExercises((prev) =>
      prev.map((exercise, exIdx) => {
        if (exIdx !== exerciseIndex) {
          return exercise;
        }
        return {
          ...exercise,
          sets: exercise.sets.map((item, sIdx) =>
            sIdx === setIndex ? { ...item, ...patch } : item,
          ),
        };
      }),
    );
  }

  function addSet(exerciseIndex: number) {
    setExercises((prev) =>
      prev.map((exercise, exIdx) => {
        if (exIdx !== exerciseIndex) {
          return exercise;
        }
        const lastSet = exercise.sets[exercise.sets.length - 1];
        const nextSet: PerformedSetDraft = {
          key: nextSetDraftKey(),
          reps: lastSet?.reps ?? String(exercise.targetReps),
          weight: lastSet?.weight ?? String(exercise.targetWeight),
          weightUnit: lastSet?.weightUnit ?? exercise.targetWeightUnit,
          done: false,
        };
        return {
          ...exercise,
          sets: [...exercise.sets, nextSet],
        };
      }),
    );
  }

  function removeSet(exerciseIndex: number, setIndex: number) {
    setExercises((prev) =>
      prev.map((exercise, exIdx) => {
        if (exIdx !== exerciseIndex || exercise.sets.length <= 1) {
          return exercise;
        }
        return {
          ...exercise,
          sets: exercise.sets.filter((_, sIdx) => sIdx !== setIndex),
        };
      }),
    );
  }

  async function handleFinishWorkout() {
    setValidationError(null);

    const payloadExercises: WorkoutExerciseCreate[] = [];
    for (const [exIdx, exercise] of exercises.entries()) {
      if (exercise.sets.length === 0) {
        setValidationError(`${exercise.name} needs at least one set.`);
        setStepIndex(exIdx);
        return;
      }

      const parsedSets: WorkoutExerciseCreate["sets"] = [];
      for (const [setIdx, setDraft] of exercise.sets.entries()) {
        const repsNum = Number(setDraft.reps);
        if (!Number.isInteger(repsNum) || repsNum < 1 || repsNum > 500) {
          setValidationError(
            `${exercise.name}, Set ${setIdx + 1}: reps must be an integer between 1 and 500.`,
          );
          setStepIndex(exIdx);
          return;
        }

        const weightNum = Number(setDraft.weight);
        if (setDraft.weight.trim() === "" || Number.isNaN(weightNum) || weightNum < 0) {
          setValidationError(`${exercise.name}, Set ${setIdx + 1}: weight must be 0 or greater.`);
          setStepIndex(exIdx);
          return;
        }

        parsedSets.push({
          reps: repsNum,
          weight: weightNum,
          weight_unit: setDraft.weightUnit,
        });
      }

      payloadExercises.push({
        name: exercise.name,
        routine_exercise_id: exercise.routineExerciseId,
        notes: exercise.notes,
        sets: parsedSets,
      });
    }

    let parsedDuration: number | null = null;
    if (durationMinutesInput.trim() !== "") {
      const candidate = Number(durationMinutesInput);
      if (!Number.isInteger(candidate) || candidate < 1 || candidate > 240) {
        setValidationError("Workout duration must be a whole number between 1 and 240 minutes.");
        return;
      }
      parsedDuration = candidate;
    } else if (isDailyMode) {
      setValidationError("Workout duration must be a whole number between 1 and 240 minutes.");
      return;
    }

    try {
      if (dailyWorkout && habitId) {
        const response = await completeDailyMutation.mutateAsync({
          habit_id: habitId,
          duration_minutes: parsedDuration ?? dailyWorkout.duration_minutes,
          workout_name: dailyWorkout.name,
          workout_key: dailyWorkout.workout_key,
          weight_unit: dailyWorkout.weight_unit,
          local_date: asOfDate,
          notes: workoutNotes.trim() || null,
          exercises: payloadExercises,
        });
        setCompletedResult(response);
      } else if (routineId) {
        const response = await completeMutation.mutateAsync({
          routineId,
          body: {
            local_date: asOfDate,
            ...(parsedDuration !== null ? { duration_minutes: parsedDuration } : {}),
            notes: workoutNotes.trim() || null,
            exercises: payloadExercises,
          },
        });
        setCompletedResult(response);
      }
    } catch {
      // Mutation error surfaces via mutation state
    }
  }

  if (completedResult !== null) {
    return (
      <Card aria-label="Workout Complete">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
              <span>Workout Complete</span>
            </CardTitle>
            <Badge variant="success">Saved to History</Badge>
          </div>
          <CardDescription>
            {completedResult.workout.routine_name} · {completedResult.workout.local_date}
            {completedResult.workout.duration_minutes
              ? ` · ${completedResult.workout.duration_minutes} min`
              : ""}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Total Sets</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {completedResult.workout.total_sets}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Total Reps</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {completedResult.workout.total_reps}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Volume (kg)</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {completedResult.workout.total_volume_kg} kg
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Volume (lb)</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {completedResult.workout.total_volume_lb} lb
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3.5">
            <Badge variant="success">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{completedResult.streak.current_streak}d streak</span>
            </Badge>
            <Badge variant="secondary">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Best {completedResult.streak.longest_streak}d</span>
            </Badge>
            <span className="text-xs text-muted-foreground">
              {completedResult.workout.habit_name} updated automatically.
            </span>
          </div>

          {completedResult.newly_unlocked_achievements &&
          completedResult.newly_unlocked_achievements.length > 0 ? (
            <AchievementUnlockBanner
              achievements={completedResult.newly_unlocked_achievements}
              onViewAchievements={onNavigateToAchievements}
            />
          ) : null}
        </CardContent>

        <CardFooter className="flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onExit} className="w-full sm:w-auto">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Routines</span>
          </Button>
          <Button onClick={onViewHistory} className="w-full sm:w-auto">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>View Workout History</span>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  if (!isDailyMode && routineQuery.isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
      >
        Loading guided workout…
      </div>
    );
  }

  if (!isDailyMode && routineQuery.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Unable to load routine</p>
            <p>
              {routineQuery.error instanceof Error
                ? routineQuery.error.message
                : "Unexpected error loading routine."}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={onExit} className="w-full sm:w-auto">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              void routineQuery.refetch();
            }}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      </div>
    );
  }

  const routine = isDailyMode ? null : (routineQuery.data ?? null);
  const currentExercise = exercises[stepIndex];

  if ((!isDailyMode && !routine) || !currentExercise) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No exercises in this routine</CardTitle>
          <CardDescription>Edit this routine to add at least one exercise.</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button variant="outline" onClick={onExit}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Routines</span>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  const totalExercises = exercises.length;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalExercises - 1;
  const doneCount = currentExercise.sets.filter((s) => s.done).length;
  const previousExercise = routine ? findPreviousExercise(routine, currentExercise) : null;
  const activeMutation = isDailyMode ? completeDailyMutation : completeMutation;
  const workoutTitle = dailyWorkout ? dailyWorkout.name : (routine?.name ?? "Guided Workout");
  const workoutSubtitle = dailyWorkout
    ? `${habitName ?? "Kettlebell"} · ${dailyWorkout.focus_title}`
    : (routine?.habit_name ?? "");

  const errorMessage =
    validationError ??
    (activeMutation.isError
      ? activeMutation.error instanceof Error
        ? activeMutation.error.message
        : "Unable to save workout."
      : null);

  return (
    <div className="flex flex-col gap-4">
      <Card aria-label="Guided Workout Header">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Dumbbell className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>{workoutTitle}</span>
              </CardTitle>
              <CardDescription>{workoutSubtitle}</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={onExit}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Exit</span>
            </Button>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary">
                Exercise {stepIndex + 1} of {totalExercises}
              </Badge>
              {dailyWorkout ? (
                <Badge variant="secondary">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{dailyWorkout.duration_minutes} min daily</span>
                </Badge>
              ) : null}
            </div>
            <Badge variant={doneCount === currentExercise.sets.length ? "success" : "secondary"}>
              {doneCount} / {currentExercise.sets.length} sets done
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {errorMessage !== null ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <Card aria-label="Current Exercise">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-lg">{currentExercise.name}</CardTitle>
              <CardDescription>
                Target: {currentExercise.targetSets} × {currentExercise.targetReps} @{" "}
                {currentExercise.targetWeight} {currentExercise.targetWeightUnit}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => addSet(stepIndex)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Set</span>
            </Button>
          </div>
          {currentExercise.notes ? (
            <p className="mt-1 text-xs text-muted-foreground">{currentExercise.notes}</p>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <KettlebellExerciseAnimation
            animationKey={currentExercise.animationKey}
            exerciseName={currentExercise.name}
            formCues={currentExercise.formCues}
          />

          {routine ? (
            <section
              aria-label="Previous Session"
              className="rounded-xl border border-border bg-muted/40 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous Session</span>
                </span>
                {routine.previous_session && previousExercise ? (
                  <span className="text-xs text-muted-foreground">
                    {routine.previous_session.local_date} · {previousExercise.total_reps} reps
                  </span>
                ) : null}
              </div>

              {previousExercise && previousExercise.sets.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {previousExercise.sets.map((prevSet) => (
                    <Badge key={prevSet.set_number} variant="secondary">
                      Set {prevSet.set_number}: {prevSet.reps} × {prevSet.weight}{" "}
                      {prevSet.weight_unit}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  First session for this exercise — log your baseline sets below.
                </p>
              )}
            </section>
          ) : null}

          <div className="flex flex-col gap-3">
            {currentExercise.sets.map((setDraft, setIdx) => (
              <div
                key={setDraft.key}
                className={cn(
                  "flex flex-col gap-3 rounded-xl border p-3.5 transition-colors",
                  setDraft.done ? "border-success/40 bg-success-soft/40" : "border-border bg-card",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">Set {setIdx + 1}</span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={setDraft.done ? "default" : "outline"}
                      size="sm"
                      aria-pressed={setDraft.done}
                      aria-label={`Mark set ${setIdx + 1} done`}
                      onClick={() => updateSet(stepIndex, setIdx, { done: !setDraft.done })}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>{setDraft.done ? "Done" : "Mark Done"}</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Remove set ${setIdx + 1}`}
                      onClick={() => removeSet(stepIndex, setIdx)}
                      disabled={currentExercise.sets.length <= 1}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                      <span className="sr-only">Remove set {setIdx + 1}</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`${setDraft.key}-reps`} className="text-xs">
                      Reps
                    </Label>
                    <Input
                      id={`${setDraft.key}-reps`}
                      aria-label={`Set ${setIdx + 1} reps`}
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="500"
                      value={setDraft.reps}
                      onChange={(event) =>
                        updateSet(stepIndex, setIdx, { reps: event.target.value })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`${setDraft.key}-weight`} className="text-xs">
                      Weight
                    </Label>
                    <Input
                      id={`${setDraft.key}-weight`}
                      aria-label={`Set ${setIdx + 1} weight`}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={setDraft.weight}
                      onChange={(event) =>
                        updateSet(stepIndex, setIdx, { weight: event.target.value })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`${setDraft.key}-unit`} className="text-xs">
                      Unit
                    </Label>
                    <select
                      id={`${setDraft.key}-unit`}
                      aria-label={`Set ${setIdx + 1} unit`}
                      value={setDraft.weightUnit}
                      onChange={(event) =>
                        updateSet(stepIndex, setIdx, {
                          weightUnit: event.target.value as WeightUnit,
                        })
                      }
                      className="flex min-h-11 w-full rounded-lg border border-border bg-card px-2.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                    >
                      <option value="kg">kg</option>
                      <option value="lb">lb</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {isLastStep ? (
            <div className="flex flex-col gap-3 border-t border-border pt-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={durationId}>
                  {isDailyMode
                    ? "Workout Duration (minutes)"
                    : "Workout Duration (minutes, optional)"}
                </Label>
                <Input
                  id={durationId}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="240"
                  placeholder="e.g. 20"
                  value={durationMinutesInput}
                  onChange={(event) => setDurationMinutesInput(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={notesId}>Workout Notes (optional)</Label>
                <Textarea
                  id={notesId}
                  placeholder="How did grip, breathing, or bell weight feel today?"
                  value={workoutNotes}
                  onChange={(event) => setWorkoutNotes(event.target.value)}
                  maxLength={2000}
                />
              </div>
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="grid grid-cols-2 gap-2 border-t border-border pt-4">
          <Button
            variant="outline"
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            disabled={isFirstStep || activeMutation.isPending}
            className="w-full"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Previous</span>
          </Button>

          {isLastStep ? (
            <Button
              onClick={() => {
                void handleFinishWorkout();
              }}
              disabled={activeMutation.isPending}
              className="w-full"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{activeMutation.isPending ? "Saving…" : "Finish & Save Workout"}</span>
            </Button>
          ) : (
            <Button
              onClick={() => setStepIndex((prev) => Math.min(totalExercises - 1, prev + 1))}
              className="w-full"
            >
              <span>Next Exercise</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
