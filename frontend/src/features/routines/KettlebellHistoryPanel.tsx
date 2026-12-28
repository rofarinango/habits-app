import { AlertCircle, BarChart3, Lock, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { WeightUnit } from "../../api/client";
import { useKettlebellHistoryQuery } from "../../api/queries";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";

export function KettlebellHistoryPanel() {
  const [displayUnit, setDisplayUnit] = useState<WeightUnit>("kg");
  const historyQuery = useKettlebellHistoryQuery({ display_unit: displayUnit });

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Kettlebell Volume Controls">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Cumulative Volume &amp; Workout History</span>
              </CardTitle>
              <CardDescription>
                Server-normalized volume trends across all recorded Kettlebell workouts.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="secondary">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Immutable</span>
              </Badge>
              <fieldset
                aria-label="Volume display unit"
                className="inline-flex items-center gap-1 border-0 p-0"
              >
                <Button
                  size="sm"
                  variant={displayUnit === "kg" ? "default" : "outline"}
                  aria-pressed={displayUnit === "kg"}
                  onClick={() => setDisplayUnit("kg")}
                >
                  kg
                </Button>
                <Button
                  size="sm"
                  variant={displayUnit === "lb" ? "default" : "outline"}
                  aria-pressed={displayUnit === "lb"}
                  onClick={() => setDisplayUnit("lb")}
                >
                  lb
                </Button>
              </fieldset>
            </div>
          </div>
        </CardHeader>
      </Card>

      {historyQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading Kettlebell history…
        </div>
      ) : null}

      {historyQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Unable to load Kettlebell history</p>
              <p>
                {historyQuery.error instanceof Error
                  ? historyQuery.error.message
                  : "Unexpected error fetching Kettlebell history."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void historyQuery.refetch();
            }}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {historyQuery.isSuccess && historyQuery.data.total_sessions === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">No Kettlebell workouts logged yet</CardTitle>
            <CardDescription>
              Start a guided workout from your Routine templates to begin building your cumulative
              volume history.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {historyQuery.isSuccess && historyQuery.data.total_sessions > 0 ? (
        <>
          <section aria-label="Volume Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Workouts</CardDescription>
                <CardTitle className="text-2xl">{historyQuery.data.total_sessions}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Cumulative Volume</CardDescription>
                <CardTitle className="text-2xl">
                  {historyQuery.data.cumulative_volume} {historyQuery.data.display_unit}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Reps</CardDescription>
                <CardTitle className="text-2xl">{historyQuery.data.total_reps}</CardTitle>
              </CardHeader>
            </Card>
          </section>

          <Card aria-label="Cumulative Volume Trend">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Cumulative Volume Trend</CardTitle>
              <CardDescription>
                Chronological progression in {historyQuery.data.display_unit}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(() => {
                const maxCumulative = Math.max(
                  ...historyQuery.data.trend_points.map((pt) => pt.cumulative_volume),
                  1,
                );
                return historyQuery.data.trend_points.map((point) => {
                  const barWidthPercent = Math.max(
                    6,
                    Math.round((point.cumulative_volume / maxCumulative) * 100),
                  );
                  return (
                    <div key={point.session_id} className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {point.local_date} · {point.routine_name}
                        </span>
                        <span className="text-muted-foreground">
                          +{point.session_volume} {historyQuery.data.display_unit} (
                          {point.cumulative_volume} {historyQuery.data.display_unit} total)
                        </span>
                      </div>
                      <div
                        className="h-3 w-full overflow-hidden rounded-full bg-muted"
                        role="img"
                        aria-label={`${point.local_date}: ${point.cumulative_volume} ${historyQuery.data.display_unit} cumulative`}
                      >
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${barWidthPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                });
              })()}
            </CardContent>
          </Card>

          <section aria-label="Completed Workouts" className="flex flex-col gap-3">
            {historyQuery.data.items.map((workout) => (
              <Card key={workout.session_id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{workout.routine_name}</CardTitle>
                        {workout.source === "daily_generated" ? (
                          <Badge variant="secondary">Daily Workout</Badge>
                        ) : null}
                      </div>
                      <CardDescription>
                        {workout.local_date} · {workout.habit_name} · {workout.total_sets} sets ·{" "}
                        {workout.total_reps} reps
                        {workout.duration_minutes ? ` · ${workout.duration_minutes} min` : ""}
                      </CardDescription>
                    </div>
                    <Badge variant="success">
                      {workout.display_volume} {workout.display_unit}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-3 pt-0">
                  {workout.notes ? (
                    <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-foreground">
                      {workout.notes}
                    </p>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    {workout.exercises.map((exercise, exIdx) => (
                      <div
                        key={`${workout.session_id}-${exercise.routine_exercise_id ?? exIdx}`}
                        className="flex flex-col gap-1.5 rounded-xl bg-muted/40 p-3"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {exercise.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {exercise.total_sets} sets · {exercise.total_reps} reps
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {exercise.sets.map((s) => (
                            <Badge key={s.set_number} variant="secondary">
                              Set {s.set_number}: {s.reps} × {s.weight} {s.weight_unit}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        </>
      ) : null}
    </div>
  );
}
