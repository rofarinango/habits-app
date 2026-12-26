import { AlertCircle, History, Lock, RefreshCw } from "lucide-react";
import { useId, useState } from "react";
import type { SessionLog } from "../../api/client";
import { useHabitsQuery, useSessionsQuery } from "../../api/queries";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Label } from "../../components/ui/label";

export interface HistoryViewProps {
  asOfDate: string;
}

function formatDomainLabel(domain: SessionLog["habit_domain"]): string {
  if (domain === "kettlebell") {
    return "Kettlebell";
  }
  if (domain === "reading") {
    return "Reading";
  }
  return "Generic";
}

function formatLoggedTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function HistoryView({ asOfDate }: HistoryViewProps) {
  const filterSelectId = useId();
  const [selectedHabitId, setSelectedHabitId] = useState("");

  const habitsQuery = useHabitsQuery({
    include_archived: true,
    as_of_date: asOfDate,
  });

  const sessionsQuery = useSessionsQuery(
    selectedHabitId ? { habit_id: selectedHabitId } : undefined,
  );

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="History Header">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>History</span>
            </CardTitle>
            <Badge variant="secondary">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Immutable log</span>
            </Badge>
          </div>
          <CardDescription>
            Reverse-chronological record of every recorded Session/Log entry across active and
            archived Habits.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex w-full flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor={filterSelectId}>Filter by habit</Label>
            <select
              id={filterSelectId}
              value={selectedHabitId}
              onChange={(event) => setSelectedHabitId(event.target.value)}
              className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              <option value="">All habits</option>
              {(habitsQuery.data?.items ?? []).map((habit) => (
                <option key={habit.id} value={habit.id}>
                  {habit.name}
                  {habit.is_archived ? " (Archived)" : ""}
                </option>
              ))}
            </select>
          </div>

          {sessionsQuery.isSuccess ? (
            <Badge variant="secondary">
              {sessionsQuery.data.total} {sessionsQuery.data.total === 1 ? "entry" : "entries"}
            </Badge>
          ) : null}
        </CardContent>
      </Card>

      {sessionsQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading session history…
        </div>
      ) : null}

      {sessionsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Unable to load session history</p>
              <p>
                {sessionsQuery.error instanceof Error
                  ? sessionsQuery.error.message
                  : "Unexpected error fetching session history."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void sessionsQuery.refetch();
            }}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {sessionsQuery.isSuccess && sessionsQuery.data.items.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No sessions logged yet</CardTitle>
            <CardDescription>
              {selectedHabitId
                ? "No Session/Log entries recorded for the selected Habit."
                : "Log a session from the Today dashboard to start building your immutable timeline."}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {sessionsQuery.isSuccess && sessionsQuery.data.items.length > 0 ? (
        <section aria-label="Session History Feed" className="flex flex-col gap-3">
          {sessionsQuery.data.items.map((session) => (
            <Card key={session.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <CardTitle className="text-base">{session.habit_name}</CardTitle>
                    <CardDescription>
                      {session.local_date} · Logged {formatLoggedTimestamp(session.logged_at)}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{formatDomainLabel(session.habit_domain)}</Badge>
                    {session.habit_is_archived ? (
                      <Badge variant="destructive">Archived</Badge>
                    ) : null}
                    {session.quantity !== null ? (
                      <Badge variant="success">
                        {session.quantity}
                        {session.unit ? ` ${session.unit}` : ""}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              {session.notes ? (
                <CardContent className="pt-0">
                  <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-foreground">
                    {session.notes}
                  </p>
                </CardContent>
              ) : null}
            </Card>
          ))}
        </section>
      ) : null}
    </div>
  );
}
