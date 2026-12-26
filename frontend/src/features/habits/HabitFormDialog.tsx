import { AlertCircle } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import type { FrequencyType, Habit, HabitDomain } from "../../api/client";
import { useCreateHabitMutation, useUpdateHabitMutation } from "../../api/queries";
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
import { cn } from "../../lib/utils";

export const WEEKDAYS: ReadonlyArray<{ iso: number; short: string; label: string }> = [
  { iso: 1, short: "Mon", label: "Monday" },
  { iso: 2, short: "Tue", label: "Tuesday" },
  { iso: 3, short: "Wed", label: "Wednesday" },
  { iso: 4, short: "Thu", label: "Thursday" },
  { iso: 5, short: "Fri", label: "Friday" },
  { iso: 6, short: "Sat", label: "Saturday" },
  { iso: 7, short: "Sun", label: "Sunday" },
];

export interface HabitFormDialogProps {
  habit: Habit | null;
  asOfDate: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HabitFormDialog({ habit, asOfDate, open, onOpenChange }: HabitFormDialogProps) {
  const isEditing = habit !== null;

  const nameId = useId();
  const descriptionId = useId();
  const domainId = useId();
  const frequencyId = useId();
  const targetValueId = useId();
  const unitId = useId();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [domain, setDomain] = useState<HabitDomain>("generic");
  const [frequencyType, setFrequencyType] = useState<FrequencyType>("daily");
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([]);
  const [targetValueText, setTargetValueText] = useState("");
  const [unit, setUnit] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const createMutation = useCreateHabitMutation(asOfDate);
  const updateMutation = useUpdateHabitMutation(asOfDate);
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (!open) {
      return;
    }
    if (habit) {
      setName(habit.name);
      setDescription(habit.description ?? "");
      setDomain(habit.domain);
      setFrequencyType(habit.frequency_type);
      setSelectedWeekdays(habit.target_weekdays ?? []);
      setTargetValueText(habit.target_value !== null ? String(habit.target_value) : "");
      setUnit(habit.unit ?? "");
    } else {
      setName("");
      setDescription("");
      setDomain("generic");
      setFrequencyType("daily");
      setSelectedWeekdays([]);
      setTargetValueText("");
      setUnit("");
    }
    setValidationError(null);
    createMutation.reset();
    updateMutation.reset();
  }, [open, habit, createMutation.reset, updateMutation.reset]);

  function toggleWeekday(isoDay: number) {
    setSelectedWeekdays((prev) =>
      prev.includes(isoDay)
        ? prev.filter((day) => day !== isoDay)
        : [...prev, isoDay].sort((a, b) => a - b),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError("Habit name is required.");
      return;
    }

    if (frequencyType === "weekly_days" && selectedWeekdays.length === 0) {
      setValidationError("Select at least one weekday for a weekly schedule.");
      return;
    }

    let parsedTarget: number | null = null;
    const trimmedTarget = targetValueText.trim();
    if (trimmedTarget.length > 0) {
      const numeric = Number(trimmedTarget);
      if (Number.isNaN(numeric) || numeric <= 0) {
        setValidationError("Target value must be a positive number.");
        return;
      }
      parsedTarget = numeric;
    }

    const commonFields = {
      name: trimmedName,
      description: description.trim() || null,
      domain,
      frequency_type: frequencyType,
      target_weekdays: frequencyType === "weekly_days" ? selectedWeekdays : null,
      target_value: parsedTarget,
      unit: unit.trim() || null,
    };

    try {
      if (habit) {
        await updateMutation.mutateAsync({
          habitId: habit.id,
          body: commonFields,
        });
      } else {
        await createMutation.mutateAsync(commonFields);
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
        : "Unable to save habit."
      : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Habit" : "New Habit"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this Habit's schedule or target without affecting historical Session/Log records."
              : "Define a recurring Habit tracked with immutable Session/Log entries and server-computed streaks."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {errorMessage !== null ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              id={nameId}
              placeholder="e.g. Morning Mobility"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={descriptionId}>Description (optional)</Label>
            <Textarea
              id={descriptionId}
              placeholder="Short note about what counts as complete…"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={domainId}>Domain</Label>
              <select
                id={domainId}
                value={domain}
                onChange={(event) => setDomain(event.target.value as HabitDomain)}
                className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              >
                <option value="generic">Generic</option>
                <option value="kettlebell">Kettlebell</option>
                <option value="reading">Reading</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={frequencyId}>Schedule</Label>
              <select
                id={frequencyId}
                value={frequencyType}
                onChange={(event) => setFrequencyType(event.target.value as FrequencyType)}
                className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              >
                <option value="daily">Daily</option>
                <option value="weekly_days">Specific weekdays</option>
              </select>
            </div>
          </div>

          {frequencyType === "weekly_days" ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-foreground">Target weekdays</legend>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const isSelected = selectedWeekdays.includes(day.iso);
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      aria-label={day.label}
                      aria-pressed={isSelected}
                      onClick={() => toggleWeekday(day.iso)}
                      className={cn(
                        "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-muted",
                      )}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={targetValueId}>Daily target (optional)</Label>
              <Input
                id={targetValueId}
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder="e.g. 15"
                value={targetValueText}
                onChange={(event) => setTargetValueText(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={unitId}>Unit (optional)</Label>
              <Input
                id={unitId}
                placeholder="e.g. min, pages, reps"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                maxLength={32}
              />
            </div>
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
              {isSubmitting ? "Saving…" : isEditing ? "Save Changes" : "Create Habit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
