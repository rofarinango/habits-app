import { AlertCircle, ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import type { Habit, Routine, RoutineExerciseInput, WeightUnit } from "../../api/client";
import {
  useCreateRoutineMutation,
  useKettlebellExerciseCatalogQuery,
  useUpdateRoutineMutation,
} from "../../api/queries";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";

interface ExerciseDraft {
  key: string;
  name: string;
  animationKey: string | null;
  targetSets: string;
  targetReps: string;
  targetWeight: string;
  weightUnit: WeightUnit;
  notes: string;
}

export interface RoutineFormDialogProps {
  routine: Routine | null;
  kettlebellHabits: Habit[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateToHabits?: () => void;
}

let draftCounter = 0;

function nextDraftKey(): string {
  draftCounter += 1;
  return `exercise-draft-${draftCounter}`;
}

function createEmptyExercise(defaultUnit: WeightUnit): ExerciseDraft {
  return {
    key: nextDraftKey(),
    name: "",
    animationKey: null,
    targetSets: "3",
    targetReps: "10",
    targetWeight: "16",
    weightUnit: defaultUnit,
    notes: "",
  };
}

export function RoutineFormDialog({
  routine,
  kettlebellHabits,
  open,
  onOpenChange,
  onNavigateToHabits,
}: RoutineFormDialogProps) {
  const isEditing = routine !== null;

  const habitSelectId = useId();
  const nameId = useId();
  const descriptionId = useId();
  const defaultUnitId = useId();

  const [habitId, setHabitId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [defaultWeightUnit, setDefaultWeightUnit] = useState<WeightUnit>("kg");
  const [exercises, setExercises] = useState<ExerciseDraft[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const createMutation = useCreateRoutineMutation();
  const updateMutation = useUpdateRoutineMutation();
  const catalogQuery = useKettlebellExerciseCatalogQuery();
  const catalogItems = catalogQuery.data?.items ?? [];
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (!open) {
      return;
    }
    if (routine) {
      setHabitId(routine.habit_id);
      setName(routine.name);
      setDescription(routine.description ?? "");
      setDefaultWeightUnit(routine.default_weight_unit);
      setExercises(
        routine.exercises.map((ex) => ({
          key: ex.id,
          name: ex.name,
          animationKey: ex.animation_key ?? null,
          targetSets: String(ex.target_sets),
          targetReps: String(ex.target_reps),
          targetWeight: String(ex.target_weight),
          weightUnit: ex.weight_unit,
          notes: ex.notes ?? "",
        })),
      );
    } else {
      setHabitId(kettlebellHabits[0]?.id ?? "");
      setName("");
      setDescription("");
      setDefaultWeightUnit("kg");
      setExercises([createEmptyExercise("kg")]);
    }
    setValidationError(null);
    createMutation.reset();
    updateMutation.reset();
  }, [open, routine, kettlebellHabits, createMutation.reset, updateMutation.reset]);

  function updateExercise(index: number, patch: Partial<ExerciseDraft>) {
    setExercises((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function moveExercise(index: number, direction: -1 | 1) {
    setExercises((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved === undefined) {
        return prev;
      }
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function removeExercise(index: number) {
    setExercises((prev) => prev.filter((_, idx) => idx !== index));
  }

  function addExercise() {
    setExercises((prev) => [...prev, createEmptyExercise(defaultWeightUnit)]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!isEditing && !habitId) {
      setValidationError("Select an active Kettlebell Habit first.");
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError("Routine name is required.");
      return;
    }

    if (exercises.length === 0) {
      setValidationError("Add at least one exercise to this routine.");
      return;
    }

    const parsedExercises: RoutineExerciseInput[] = [];
    for (const [idx, draft] of exercises.entries()) {
      const exName = draft.name.trim();
      if (!exName) {
        setValidationError(`Exercise ${idx + 1} name is required.`);
        return;
      }
      const setsNum = Number(draft.targetSets);
      if (!Number.isInteger(setsNum) || setsNum < 1 || setsNum > 50) {
        setValidationError(`Exercise ${idx + 1} target sets must be an integer between 1 and 50.`);
        return;
      }
      const repsNum = Number(draft.targetReps);
      if (!Number.isInteger(repsNum) || repsNum < 1 || repsNum > 500) {
        setValidationError(`Exercise ${idx + 1} target reps must be an integer between 1 and 500.`);
        return;
      }
      const weightNum = Number(draft.targetWeight);
      if (draft.targetWeight.trim() === "" || Number.isNaN(weightNum) || weightNum < 0) {
        setValidationError(`Exercise ${idx + 1} target weight must be 0 or greater.`);
        return;
      }
      parsedExercises.push({
        name: exName,
        target_sets: setsNum,
        target_reps: repsNum,
        target_weight: weightNum,
        weight_unit: draft.weightUnit,
        ...(draft.animationKey ? { animation_key: draft.animationKey } : {}),
        notes: draft.notes.trim() || null,
      });
    }

    try {
      if (routine) {
        await updateMutation.mutateAsync({
          routineId: routine.id,
          body: {
            name: trimmedName,
            description: description.trim() || null,
            default_weight_unit: defaultWeightUnit,
            exercises: parsedExercises,
          },
        });
      } else {
        await createMutation.mutateAsync({
          habit_id: habitId,
          name: trimmedName,
          description: description.trim() || null,
          default_weight_unit: defaultWeightUnit,
          exercises: parsedExercises,
        });
      }
      onOpenChange(false);
    } catch {
      // API errors surface via mutation state
    }
  }

  const mutationError = createMutation.isError
    ? createMutation.error
    : updateMutation.isError
      ? updateMutation.error
      : null;

  const errorMessage =
    validationError ??
    (mutationError
      ? mutationError instanceof Error
        ? mutationError.message
        : "Unable to save routine."
      : null);

  const missingKettlebellHabit = !isEditing && kettlebellHabits.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Routine" : "New Kettlebell Routine"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this template's details or exercise order. Previously recorded workout logs remain unchanged."
              : "Build a reusable ordered Kettlebell template with target sets, reps, and kg/lb loads."}
          </DialogDescription>
        </DialogHeader>

        {missingKettlebellHabit ? (
          <div className="mt-4 flex flex-col gap-4">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/60 p-4 text-sm text-foreground"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Create a Kettlebell Habit first</p>
                <p className="text-muted-foreground">
                  Every Kettlebell Routine links to an active Habit with domain{" "}
                  <span className="font-medium text-foreground">Kettlebell</span> so completed
                  workouts automatically update its streak.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {onNavigateToHabits ? (
                <Button
                  onClick={() => {
                    onOpenChange(false);
                    onNavigateToHabits();
                  }}
                >
                  Go to Habits
                </Button>
              ) : null}
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
            {errorMessage !== null ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={habitSelectId}>Kettlebell Habit</Label>
                {isEditing ? (
                  <Input id={habitSelectId} value={routine.habit_name} disabled readOnly />
                ) : (
                  <select
                    id={habitSelectId}
                    value={habitId}
                    onChange={(event) => setHabitId(event.target.value)}
                    className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    {kettlebellHabits.map((habit) => (
                      <option key={habit.id} value={habit.id}>
                        {habit.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={defaultUnitId}>Default Weight Unit</Label>
                <select
                  id={defaultUnitId}
                  value={defaultWeightUnit}
                  onChange={(event) => setDefaultWeightUnit(event.target.value as WeightUnit)}
                  className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                >
                  <option value="kg">Kilograms (kg)</option>
                  <option value="lb">Pounds (lb)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={nameId}>Routine Name</Label>
              <Input
                id={nameId}
                placeholder="e.g. Simple & Sinister"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={descriptionId}>Description (optional)</Label>
              <Textarea
                id={descriptionId}
                placeholder="Notes on pacing, warmup, or progression cues…"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Ordered Exercises</h3>
                  <p className="text-xs text-muted-foreground">
                    Guided workouts step through exercises in this exact order.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={addExercise}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Exercise</span>
                </Button>
              </div>

              {exercises.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  No exercises added yet. Tap Add Exercise to include at least one movement.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {exercises.map((exercise, index) => {
                    const exLabel = `Exercise ${index + 1}`;
                    return (
                      <div
                        key={exercise.key}
                        className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {exLabel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Move ${exLabel} up`}
                              onClick={() => moveExercise(index, -1)}
                              disabled={index === 0}
                            >
                              <ArrowUp className="h-4 w-4" aria-hidden="true" />
                              <span className="sr-only">Move up</span>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Move ${exLabel} down`}
                              onClick={() => moveExercise(index, 1)}
                              disabled={index === exercises.length - 1}
                            >
                              <ArrowDown className="h-4 w-4" aria-hidden="true" />
                              <span className="sr-only">Move down</span>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Remove ${exLabel}`}
                              onClick={() => removeExercise(index)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                              <span className="sr-only">Remove</span>
                            </Button>
                          </div>
                        </div>

                        {catalogItems.length > 0 ? (
                          <div className="flex flex-col gap-1.5">
                            <Label htmlFor={`${exercise.key}-catalog`}>
                              {exLabel} Guided Exercise (optional)
                            </Label>
                            <select
                              id={`${exercise.key}-catalog`}
                              value={exercise.animationKey ?? ""}
                              onChange={(event) => {
                                const selectedKey = event.target.value;
                                if (!selectedKey) {
                                  updateExercise(index, { animationKey: null });
                                  return;
                                }
                                const item = catalogItems.find(
                                  (entry) => entry.animation_key === selectedKey,
                                );
                                updateExercise(index, {
                                  animationKey: selectedKey,
                                  ...(item && !exercise.name.trim() ? { name: item.name } : {}),
                                });
                              }}
                              className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                            >
                              <option value="">Custom / auto-match by name</option>
                              {catalogItems.map((item) => (
                                <option key={item.animation_key} value={item.animation_key}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}

                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`${exercise.key}-name`}>{exLabel} Name</Label>
                          <Input
                            id={`${exercise.key}-name`}
                            placeholder="e.g. Two-Hand Swings"
                            value={exercise.name}
                            onChange={(event) =>
                              updateExercise(index, { name: event.target.value })
                            }
                            maxLength={120}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="flex flex-col gap-1.5">
                            <Label htmlFor={`${exercise.key}-sets`}>Sets</Label>
                            <Input
                              id={`${exercise.key}-sets`}
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="50"
                              value={exercise.targetSets}
                              onChange={(event) =>
                                updateExercise(index, { targetSets: event.target.value })
                              }
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <Label htmlFor={`${exercise.key}-reps`}>Reps</Label>
                            <Input
                              id={`${exercise.key}-reps`}
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="500"
                              value={exercise.targetReps}
                              onChange={(event) =>
                                updateExercise(index, { targetReps: event.target.value })
                              }
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <Label htmlFor={`${exercise.key}-weight`}>Weight</Label>
                            <Input
                              id={`${exercise.key}-weight`}
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min="0"
                              value={exercise.targetWeight}
                              onChange={(event) =>
                                updateExercise(index, { targetWeight: event.target.value })
                              }
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <Label htmlFor={`${exercise.key}-unit`}>Unit</Label>
                            <select
                              id={`${exercise.key}-unit`}
                              value={exercise.weightUnit}
                              onChange={(event) =>
                                updateExercise(index, {
                                  weightUnit: event.target.value as WeightUnit,
                                })
                              }
                              className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                            >
                              <option value="kg">kg</option>
                              <option value="lb">lb</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <Label htmlFor={`${exercise.key}-notes`}>Notes (optional)</Label>
                          <Input
                            id={`${exercise.key}-notes`}
                            placeholder="e.g. Crisp hip snap, rest as needed"
                            value={exercise.notes}
                            onChange={(event) =>
                              updateExercise(index, { notes: event.target.value })
                            }
                            maxLength={500}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
                {isSubmitting ? "Saving…" : isEditing ? "Save Changes" : "Create Routine"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
