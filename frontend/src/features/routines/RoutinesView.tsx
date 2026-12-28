import {
  AlertCircle,
  Archive,
  BarChart3,
  Clock,
  Dumbbell,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useId, useState } from "react";
import type { GeneratedDailyWorkout, Routine } from "../../api/client";
import {
  useArchiveRoutineMutation,
  useHabitsQuery,
  useRestoreRoutineMutation,
  useRoutinesQuery,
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
import { DailyWorkoutGeneratorCard } from "./DailyWorkoutGeneratorCard";
import { GuidedWorkoutSession } from "./GuidedWorkoutSession";
import { KettlebellHistoryPanel } from "./KettlebellHistoryPanel";
import { RoutineFormDialog } from "./RoutineFormDialog";

export interface RoutinesViewProps {
  asOfDate: string;
  onNavigateToHabits: () => void;
  onNavigateToAchievements?: () => void;
}

type RoutinesSubView = "templates" | "daily" | "history";

export function RoutinesView({
  asOfDate,
  onNavigateToHabits,
  onNavigateToAchievements,
}: RoutinesViewProps) {
  const archiveToggleId = useId();
  const [subView, setSubView] = useState<RoutinesSubView>("templates");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [activeWorkoutRoutineId, setActiveWorkoutRoutineId] = useState<string | null>(null);
  const [activeDailyWorkout, setActiveDailyWorkout] = useState<{
    workout: GeneratedDailyWorkout;
    habitId: string;
    habitName: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const routinesQuery = useRoutinesQuery({ include_archived: includeArchived });
  const kettlebellHabitsQuery = useHabitsQuery({
    domain: "kettlebell",
    include_archived: false,
    as_of_date: asOfDate,
  });

  const archiveMutation = useArchiveRoutineMutation();
  const restoreMutation = useRestoreRoutineMutation();

  const kettlebellHabits = kettlebellHabitsQuery.data?.items ?? [];
  const hasKettlebellHabits = kettlebellHabits.length > 0;
  const isMutating = archiveMutation.isPending || restoreMutation.isPending;

  function openCreateDialog() {
    setEditingRoutine(null);
    setDialogOpen(true);
  }

  function openEditDialog(routine: Routine) {
    setEditingRoutine(routine);
    setDialogOpen(true);
  }

  async function handleArchive(routine: Routine) {
    setActionError(null);
    try {
      await archiveMutation.mutateAsync(routine.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to archive routine.");
    }
  }

  async function handleRestore(routine: Routine) {
    setActionError(null);
    try {
      await restoreMutation.mutateAsync(routine.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to restore routine.");
    }
  }

  if (activeWorkoutRoutineId !== null) {
    if (activeDailyWorkout !== null) {
      return (
        <Card aria-label="Daily Workout Session Ready">
          <CardHeader>
            <CardTitle>{activeDailyWorkout.workout.name}</CardTitle>
            <CardDescription>{activeDailyWorkout.workout.description}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" onClick={() => setActiveDailyWorkout(null)}>
              Back to Daily Workout
            </Button>
          </CardFooter>
        </Card>
      );
    }

    return (
      <GuidedWorkoutSession
        routineId={activeWorkoutRoutineId}
        asOfDate={asOfDate}
        onExit={() => setActiveWorkoutRoutineId(null)}
        onViewHistory={() => {
          setActiveWorkoutRoutineId(null);
          setSubView("history");
        }}
        onNavigateToAchievements={onNavigateToAchievements}
      />
    );
  }

  if (activeDailyWorkout !== null) {
    return (
      <GuidedWorkoutSession
        dailyWorkout={activeDailyWorkout.workout}
        habitId={activeDailyWorkout.habitId}
        habitName={activeDailyWorkout.habitName}
        asOfDate={asOfDate}
        onExit={() => setActiveDailyWorkout(null)}
        onViewHistory={() => {
          setActiveDailyWorkout(null);
          setSubView("history");
        }}
        onNavigateToAchievements={onNavigateToAchievements}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Routines Header">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2">
                <Dumbbell className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Routines</span>
              </CardTitle>
              <CardDescription>
                Build reusable Kettlebell Routine templates, launch one-handed guided workouts, and
                review server-computed volume trends.
              </CardDescription>
            </div>
            <Button onClick={openCreateDialog} className="w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Routine</span>
            </Button>
          </div>

          <div
            role="tablist"
            aria-label="Routines sections"
            className="mt-2 grid grid-cols-3 gap-2 sm:inline-grid sm:w-auto"
          >
            <Button
              role="tab"
              aria-selected={subView === "templates"}
              variant={subView === "templates" ? "default" : "outline"}
              onClick={() => setSubView("templates")}
            >
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
              <span>Templates</span>
            </Button>
            <Button
              role="tab"
              aria-selected={subView === "daily"}
              variant={subView === "daily" ? "default" : "outline"}
              onClick={() => setSubView("daily")}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Daily Workout</span>
            </Button>
            <Button
              role="tab"
              aria-selected={subView === "history"}
              variant={subView === "history" ? "default" : "outline"}
              onClick={() => setSubView("history")}
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Workout History</span>
            </Button>
          </div>
        </CardHeader>

        {subView === "templates" ? (
          <CardFooter className="justify-between border-t border-border pt-3">
            <label
              htmlFor={archiveToggleId}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground"
            >
              <input
                id={archiveToggleId}
                type="checkbox"
                checked={includeArchived}
                onChange={(event) => setIncludeArchived(event.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Include archived</span>
            </label>
            {routinesQuery.isSuccess ? (
              <Badge variant="secondary">{routinesQuery.data.total} total</Badge>
            ) : null}
          </CardFooter>
        ) : null}
      </Card>

      {subView === "history" ? (
        <KettlebellHistoryPanel />
      ) : subView === "daily" ? (
        <DailyWorkoutGeneratorCard
          asOfDate={asOfDate}
          kettlebellHabits={kettlebellHabits}
          onStartDailyWorkout={(workout, habitId) => {
            const matchedHabit = kettlebellHabits.find((h) => h.id === habitId);
            setActiveDailyWorkout({
              workout,
              habitId,
              habitName: matchedHabit?.name ?? "Kettlebell",
            });
          }}
          onNavigateToHabits={onNavigateToHabits}
          onSavedAsRoutine={() => setSubView("templates")}
        />
      ) : (
        <>
          {kettlebellHabitsQuery.isSuccess && !hasKettlebellHabits ? (
            <Card aria-label="Kettlebell Habit Required">
              <CardHeader>
                <CardTitle className="text-base">Create a Kettlebell Habit first</CardTitle>
                <CardDescription>
                  Kettlebell Routines attach to an active Kettlebell Habit so every completed
                  workout automatically updates your streak.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button onClick={onNavigateToHabits} className="w-full sm:w-auto">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Kettlebell Habit</span>
                </Button>
              </CardFooter>
            </Card>
          ) : null}

          {actionError !== null ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          ) : null}

          {routinesQuery.isPending ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
            >
              Loading routines…
            </div>
          ) : null}

          {routinesQuery.isError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Unable to load routines</p>
                  <p>
                    {routinesQuery.error instanceof Error
                      ? routinesQuery.error.message
                      : "Unexpected error fetching routines."}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  void routinesQuery.refetch();
                }}
                className="w-full sm:w-auto"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          ) : null}

          {routinesQuery.isSuccess &&
          routinesQuery.data.items.length === 0 &&
          hasKettlebellHabits ? (
            <Card>
              <CardHeader>
                <CardTitle>No routines yet</CardTitle>
                <CardDescription>
                  {includeArchived
                    ? "You have not created any Kettlebell Routines yet."
                    : "No active Routines yet. Build a template or toggle Include archived to view archived routines."}
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button onClick={openCreateDialog} className="w-full sm:w-auto">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Routine</span>
                </Button>
              </CardFooter>
            </Card>
          ) : null}

          {routinesQuery.isSuccess && routinesQuery.data.items.length > 0 ? (
            <section aria-label="Routine Templates" className="flex flex-col gap-3">
              {routinesQuery.data.items.map((routine) => (
                <Card key={routine.id} className={routine.is_archived ? "opacity-80" : undefined}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <CardTitle className="text-base">{routine.name}</CardTitle>
                        {routine.description ? (
                          <CardDescription>{routine.description}</CardDescription>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">{routine.habit_name}</Badge>
                        <Badge variant="secondary">{routine.default_weight_unit}</Badge>
                        {routine.is_archived ? <Badge variant="destructive">Archived</Badge> : null}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-col gap-2 pb-4">
                    <ol className="flex flex-col gap-1.5 text-sm">
                      {routine.exercises.map((exercise, index) => (
                        <li
                          key={exercise.id}
                          className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2"
                        >
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">
                              {index + 1}. {exercise.name}
                            </span>
                            {exercise.notes ? (
                              <span className="text-xs text-muted-foreground">
                                {exercise.notes}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-xs font-medium text-muted-foreground">
                            {exercise.target_sets} × {exercise.target_reps} @{" "}
                            {exercise.target_weight} {exercise.weight_unit}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </CardContent>

                  <CardFooter className="flex-col items-stretch justify-between gap-3 border-t border-border pt-3 sm:flex-row sm:items-center">
                    <p className="text-xs text-muted-foreground">
                      {routine.total_completions}{" "}
                      {routine.total_completions === 1 ? "completion" : "completions"}
                      {routine.last_completed_date
                        ? ` · Last on ${routine.last_completed_date}`
                        : ""}
                    </p>
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                      {!routine.is_archived ? (
                        <Button
                          onClick={() => setActiveWorkoutRoutineId(routine.id)}
                          disabled={isMutating}
                          className="w-full sm:w-auto"
                        >
                          <Play className="h-4 w-4" aria-hidden="true" />
                          <span>Start Workout</span>
                        </Button>
                      ) : null}
                      <Button
                        variant="outline"
                        onClick={() => openEditDialog(routine)}
                        disabled={isMutating}
                        className="w-full sm:w-auto"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                      {routine.is_archived ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            void handleRestore(routine);
                          }}
                          disabled={isMutating}
                          className="w-full sm:w-auto"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Restore</span>
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          onClick={() => {
                            void handleArchive(routine);
                          }}
                          disabled={isMutating}
                          className="w-full sm:w-auto"
                        >
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          <span>Archive</span>
                        </Button>
                      )}
                    </div>
                  </CardFooter>
                </Card>
              ))}
            </section>
          ) : null}
        </>
      )}

      <RoutineFormDialog
        routine={editingRoutine}
        kettlebellHabits={kettlebellHabits}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onNavigateToHabits={onNavigateToHabits}
      />
    </div>
  );
}
