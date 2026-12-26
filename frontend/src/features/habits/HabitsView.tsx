import {
  AlertCircle,
  Archive,
  Flame,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { useId, useState } from "react";
import type { Habit } from "../../api/client";
import {
  useArchiveHabitMutation,
  useHabitsQuery,
  useRestoreHabitMutation,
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
import { HabitFormDialog, WEEKDAYS } from "./HabitFormDialog";

export interface HabitsViewProps {
  asOfDate: string;
}

function formatDomainLabel(domain: Habit["domain"]): string {
  if (domain === "kettlebell") {
    return "Kettlebell";
  }
  if (domain === "reading") {
    return "Reading";
  }
  return "Generic";
}

function formatScheduleLabel(habit: Habit): string {
  if (habit.frequency_type === "daily") {
    return "Daily";
  }
  const dayMap = new Map(WEEKDAYS.map((day) => [day.iso, day.short]));
  const labels = (habit.target_weekdays ?? []).map((iso) => dayMap.get(iso) ?? String(iso));
  return labels.length > 0 ? labels.join(", ") : "Weekly";
}

export function HabitsView({ asOfDate }: HabitsViewProps) {
  const archiveToggleId = useId();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const habitsQuery = useHabitsQuery({
    include_archived: includeArchived,
    as_of_date: asOfDate,
  });
  const archiveMutation = useArchiveHabitMutation(asOfDate);
  const restoreMutation = useRestoreHabitMutation(asOfDate);

  function openCreateDialog() {
    setEditingHabit(null);
    setDialogOpen(true);
  }

  function openEditDialog(habit: Habit) {
    setEditingHabit(habit);
    setDialogOpen(true);
  }

  async function handleArchive(habit: Habit) {
    setActionError(null);
    try {
      await archiveMutation.mutateAsync(habit.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to archive habit.");
    }
  }

  async function handleRestore(habit: Habit) {
    setActionError(null);
    try {
      await restoreMutation.mutateAsync(habit.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to restore habit.");
    }
  }

  const isMutating = archiveMutation.isPending || restoreMutation.isPending;

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Habits Header">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2">
                <ListChecks className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Habits</span>
              </CardTitle>
              <CardDescription>
                Create, edit, archive, and restore recurring Habits. Archiving preserves all
                historical Session/Log entries.
              </CardDescription>
            </div>
            <Button onClick={openCreateDialog} className="w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Habit</span>
            </Button>
          </div>
        </CardHeader>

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
          {habitsQuery.isSuccess ? (
            <Badge variant="secondary">{habitsQuery.data.total} total</Badge>
          ) : null}
        </CardFooter>
      </Card>

      {actionError !== null ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {habitsQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading habits…
        </div>
      ) : null}

      {habitsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Unable to load habits</p>
              <p>
                {habitsQuery.error instanceof Error
                  ? habitsQuery.error.message
                  : "Unexpected error fetching habits."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void habitsQuery.refetch();
            }}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {habitsQuery.isSuccess && habitsQuery.data.items.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No habits found</CardTitle>
            <CardDescription>
              {includeArchived
                ? "You have not created any Habits yet."
                : "No active Habits yet. Create a Habit or toggle Include archived to view archived entries."}
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button onClick={openCreateDialog} className="w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Habit</span>
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      {habitsQuery.isSuccess && habitsQuery.data.items.length > 0 ? (
        <section aria-label="Habit List" className="flex flex-col gap-3">
          {habitsQuery.data.items.map((habit) => (
            <Card key={habit.id} className={habit.is_archived ? "opacity-80" : undefined}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <CardTitle className="text-base">{habit.name}</CardTitle>
                    {habit.description ? (
                      <CardDescription>{habit.description}</CardDescription>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{formatDomainLabel(habit.domain)}</Badge>
                    <Badge variant="secondary">{formatScheduleLabel(habit)}</Badge>
                    {habit.is_archived ? <Badge variant="destructive">Archived</Badge> : null}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="flex flex-wrap items-center gap-2 pb-4">
                <Badge variant="secondary">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{habit.streak.current_streak}d streak</span>
                </Badge>
                <Badge variant="secondary">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Best {habit.streak.longest_streak}d</span>
                </Badge>
                {habit.target_value !== null ? (
                  <Badge variant="secondary">
                    <span>
                      Target: {habit.target_value}
                      {habit.unit ? ` ${habit.unit}` : ""}
                    </span>
                  </Badge>
                ) : null}
              </CardContent>

              <CardFooter className="justify-between border-t border-border pt-3">
                <p className="text-xs text-muted-foreground">
                  {habit.streak.total_sessions}{" "}
                  {habit.streak.total_sessions === 1 ? "session" : "sessions"} logged
                </p>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button
                    variant="outline"
                    onClick={() => openEditDialog(habit)}
                    disabled={isMutating}
                    className="w-full sm:w-auto"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  {habit.is_archived ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        void handleRestore(habit);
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
                        void handleArchive(habit);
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

      <HabitFormDialog
        habit={editingHabit}
        asOfDate={asOfDate}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}
