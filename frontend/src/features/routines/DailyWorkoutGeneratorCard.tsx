import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Dumbbell,
  Eye,
  Play,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { GeneratedDailyWorkout, Habit, WeightUnit } from "../../api/client";
import { useCreateRoutineMutation, useDailyKettlebellWorkoutQuery } from "../../api/queries";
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

const DURATION_PRESETS = [10, 15, 20, 30, 45] as const;
const MIN_MINUTES = 5;
const MAX_MINUTES = 60;

export interface DailyWorkoutGeneratorCardProps {
  asOfDate: string;
  kettlebellHabits: Habit[];
  onStartDailyWorkout: (workout: GeneratedDailyWorkout, habitId: string) => void;
  onNavigateToHabits: () => void;
  onSavedAsRoutine?: () => void;
}

export function DailyWorkoutGeneratorCard({
  asOfDate,
  kettlebellHabits,
  onStartDailyWorkout,
  onNavigateToHabits,
  onSavedAsRoutine,
}: DailyWorkoutGeneratorCardProps) {
  const durationInputId = useId();
  const habitSelectId = useId();

  const [durationInput, setDurationInput] = useState("15");
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const [selectedHabitId, setSelectedHabitId] = useState<string>(kettlebellHabits[0]?.id ?? "");
  const [savedRoutineName, setSavedRoutineName] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (kettlebellHabits.length === 0) {
      setSelectedHabitId("");
      return;
    }
    const stillExists = kettlebellHabits.some((habit) => habit.id === selectedHabitId);
    if (!stillExists && kettlebellHabits[0]) {
      setSelectedHabitId(kettlebellHabits[0].id);
    }
  }, [kettlebellHabits, selectedHabitId]);

  const parsedDuration = Number(durationInput);
  const isDurationValid =
    durationInput.trim() !== "" &&
    Number.isInteger(parsedDuration) &&
    parsedDuration >= MIN_MINUTES &&
    parsedDuration <= MAX_MINUTES;

  const durationValidationMessage = isDurationValid
    ? null
    : `Enter a whole number between ${MIN_MINUTES} and ${MAX_MINUTES} minutes.`;

  const dailyWorkoutQuery = useDailyKettlebellWorkoutQuery(
    {
      duration_minutes: isDurationValid ? parsedDuration : 15,
      local_date: asOfDate,
      weight_unit: weightUnit,
    },
    { enabled: isDurationValid },
  );

  const createRoutineMutation = useCreateRoutineMutation();

  const workout = dailyWorkoutQuery.data ?? null;
  const hasKettlebellHabits = kettlebellHabits.length > 0;
  const activeHabitId = selectedHabitId || kettlebellHabits[0]?.id || "";

  function selectPreset(minutes: number) {
    setDurationInput(String(minutes));
    setSavedRoutineName(null);
    setSaveError(null);
  }

  async function handleSaveAsRoutine() {
    if (!workout || !activeHabitId) {
      return;
    }
    setSaveError(null);
    setSavedRoutineName(null);
    try {
      const created = await createRoutineMutation.mutateAsync({
        habit_id: activeHabitId,
        name: workout.name,
        description: workout.description,
        default_weight_unit: workout.weight_unit,
        exercises: workout.exercises.map((ex) => ({
          name: ex.name,
          target_sets: ex.target_sets,
          target_reps: ex.target_reps,
          target_weight: ex.target_weight,
          weight_unit: ex.weight_unit,
          animation_key: ex.animation_key,
          notes: ex.form_cues[0] ?? null,
        })),
      });
      setSavedRoutineName(created.name);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Unable to save routine.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card aria-label="Daily Kettlebell Workout Generator">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Daily Kettlebell Workout</span>
              </CardTitle>
              <CardDescription>
                Choose how many minutes you have today to generate a structured Kettlebell workout
                with guided exercise form animations.
              </CardDescription>
            </div>
            <Badge variant="secondary">{asOfDate}</Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Quick Duration Presets
            </span>
            <fieldset className="flex flex-wrap gap-2 border-0 p-0" aria-label="Duration presets">
              {DURATION_PRESETS.map((minutes) => {
                const isActive = isDurationValid && parsedDuration === minutes;
                return (
                  <Button
                    key={minutes}
                    type="button"
                    variant={isActive ? "default" : "outline"}
                    aria-pressed={isActive}
                    className="min-h-11 min-w-14"
                    onClick={() => selectPreset(minutes)}
                  >
                    {minutes} min
                  </Button>
                );
              })}
            </fieldset>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={durationInputId}>Workout duration (minutes)</Label>
              <Input
                id={durationInputId}
                type="number"
                inputMode="numeric"
                min={MIN_MINUTES}
                max={MAX_MINUTES}
                step={1}
                value={durationInput}
                onChange={(event) => {
                  setDurationInput(event.target.value);
                  setSavedRoutineName(null);
                  setSaveError(null);
                }}
                aria-invalid={!isDurationValid}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">Weight unit</span>
              <fieldset className="grid grid-cols-2 gap-2 border-0 p-0" aria-label="Weight unit">
                <Button
                  type="button"
                  variant={weightUnit === "kg" ? "default" : "outline"}
                  aria-pressed={weightUnit === "kg"}
                  className="min-h-11"
                  onClick={() => {
                    setWeightUnit("kg");
                    setSavedRoutineName(null);
                  }}
                >
                  kg
                </Button>
                <Button
                  type="button"
                  variant={weightUnit === "lb" ? "default" : "outline"}
                  aria-pressed={weightUnit === "lb"}
                  className="min-h-11"
                  onClick={() => {
                    setWeightUnit("lb");
                    setSavedRoutineName(null);
                  }}
                >
                  lb
                </Button>
              </fieldset>
            </div>

            {kettlebellHabits.length > 1 ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={habitSelectId}>Kettlebell habit</Label>
                <select
                  id={habitSelectId}
                  value={activeHabitId}
                  onChange={(event) => setSelectedHabitId(event.target.value)}
                  className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                >
                  {kettlebellHabits.map((habit) => (
                    <option key={habit.id} value={habit.id}>
                      {habit.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {durationValidationMessage !== null ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{durationValidationMessage}</span>
            </div>
          ) : null}

          {!hasKettlebellHabits ? (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-foreground">
                  Kettlebell habit needed to log workouts
                </p>
                <p className="text-xs text-muted-foreground">
                  Create a Kettlebell habit so completed daily workouts update your streak and
                  history.
                </p>
              </div>
              <Button type="button" onClick={onNavigateToHabits} className="w-full sm:w-auto">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Kettlebell Habit</span>
              </Button>
            </div>
          ) : null}

          {saveError !== null ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          ) : null}

          {savedRoutineName !== null ? (
            <div
              role="status"
              className="flex flex-col gap-2 rounded-xl border border-success/30 bg-success-soft/50 p-3 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>Saved "{savedRoutineName}" to your Routine templates.</span>
              </div>
              {onSavedAsRoutine ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onSavedAsRoutine}
                  className="w-full sm:w-auto"
                >
                  View Templates
                </Button>
              ) : null}
            </div>
          ) : null}

          {isDurationValid && dailyWorkoutQuery.isPending ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-border bg-muted/30 p-5 text-sm text-muted-foreground"
            >
              Generating daily Kettlebell workout…
            </div>
          ) : null}

          {isDurationValid && dailyWorkoutQuery.isError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Unable to generate daily workout</p>
                  <p>
                    {dailyWorkoutQuery.error instanceof Error
                      ? dailyWorkoutQuery.error.message
                      : "Unexpected error generating daily workout."}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void dailyWorkoutQuery.refetch();
                }}
                className="w-full sm:w-auto"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          ) : null}

          {isDurationValid && workout !== null ? (
            <section
              aria-label="Generated Daily Workout Preview"
              className="flex flex-col gap-3 rounded-xl border border-border bg-muted/25 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Dumbbell className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{workout.name}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">{workout.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{workout.focus_title}</Badge>
                  <Badge variant="secondary">~{workout.estimated_duration_minutes} min</Badge>
                  <Badge variant="secondary">{workout.exercises.length} exercises</Badge>
                </div>
              </div>

              <ol className="flex flex-col gap-2 text-sm">
                {workout.exercises.map((exercise, index) => (
                  <li
                    key={`${exercise.animation_key}-${exercise.position}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-3 py-2.5"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-foreground">
                        {index + 1}. {exercise.name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Guided form animation included</span>
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 text-xs">
                      <span className="font-medium text-foreground">
                        {exercise.target_sets} × {exercise.target_reps} @ {exercise.target_weight}{" "}
                        {exercise.weight_unit}
                      </span>
                      <span className="text-muted-foreground">
                        ~{exercise.estimated_minutes} min
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </CardContent>

        <CardFooter className="flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={
              !isDurationValid ||
              !workout ||
              !hasKettlebellHabits ||
              createRoutineMutation.isPending
            }
            onClick={() => {
              void handleSaveAsRoutine();
            }}
            className="min-h-11 w-full sm:w-auto"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span>{createRoutineMutation.isPending ? "Saving…" : "Save as Routine"}</span>
          </Button>
          <Button
            type="button"
            disabled={!isDurationValid || !workout || !hasKettlebellHabits}
            onClick={() => {
              if (workout && activeHabitId) {
                onStartDailyWorkout(workout, activeHabitId);
              }
            }}
            className="min-h-11 w-full sm:w-auto"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Start Guided Workout</span>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
