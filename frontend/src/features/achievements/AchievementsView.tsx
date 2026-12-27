import { AlertCircle, Award, Lock, RefreshCw, Trophy } from "lucide-react";
import { useState } from "react";
import type { AchievementCategory, AchievementStatus, WeightUnit } from "../../api/client";
import { useAchievementsQuery } from "../../api/queries";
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

export interface AchievementsViewProps {
  asOfDate: string;
}

type CategoryFilter = "all" | AchievementCategory;
type StatusFilter = "all" | AchievementStatus;

const CATEGORY_FILTERS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: "all", label: "All Categories" },
  { id: "streak", label: "Streaks" },
  { id: "volume", label: "Volume" },
  { id: "milestone", label: "Milestones" },
];

const STATUS_FILTERS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: "all", label: "All States" },
  { id: "unlocked", label: "Unlocked" },
  { id: "in_progress", label: "In Progress" },
  { id: "locked", label: "Locked" },
];

function formatCategoryLabel(category: AchievementCategory): string {
  if (category === "streak") {
    return "Streak";
  }
  if (category === "volume") {
    return "Volume";
  }
  return "Milestone";
}

function formatStatusLabel(status: AchievementStatus): string {
  if (status === "unlocked") {
    return "Unlocked";
  }
  if (status === "in_progress") {
    return "In Progress";
  }
  return "Locked";
}

function formatUnlockDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function AchievementsView({ asOfDate }: AchievementsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [displayUnit, setDisplayUnit] = useState<WeightUnit>("kg");

  const achievementsQuery = useAchievementsQuery({
    as_of_date: asOfDate,
    display_unit: displayUnit,
    ...(categoryFilter !== "all" ? { category: categoryFilter } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
  });

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Achievements Header">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Achievements</span>
              </CardTitle>
              <CardDescription>
                Permanent, system-evaluated milestones across Streaks, Cumulative Volume, and
                Discrete Feats.
              </CardDescription>
            </div>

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
        </CardHeader>

        {achievementsQuery.isSuccess ? (
          <CardContent className="grid grid-cols-3 gap-2.5 pb-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Unlocked</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {achievementsQuery.data.unlocked_count} / {achievementsQuery.data.total_count}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">In Progress</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {achievementsQuery.data.in_progress_count}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Locked</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {achievementsQuery.data.locked_count}
              </p>
            </div>
          </CardContent>
        ) : null}

        <CardFooter className="flex-col items-stretch gap-2.5 border-t border-border pt-3">
          <fieldset aria-label="Category filter" className="flex flex-wrap gap-1.5 border-0 p-0">
            {CATEGORY_FILTERS.map((filter) => (
              <Button
                key={filter.id}
                size="sm"
                variant={categoryFilter === filter.id ? "default" : "outline"}
                aria-pressed={categoryFilter === filter.id}
                onClick={() => setCategoryFilter(filter.id)}
              >
                {filter.label}
              </Button>
            ))}
          </fieldset>

          <fieldset aria-label="Status filter" className="flex flex-wrap gap-1.5 border-0 p-0">
            {STATUS_FILTERS.map((filter) => (
              <Button
                key={filter.id}
                size="sm"
                variant={statusFilter === filter.id ? "default" : "outline"}
                aria-pressed={statusFilter === filter.id}
                onClick={() => setStatusFilter(filter.id)}
              >
                {filter.label}
              </Button>
            ))}
          </fieldset>
        </CardFooter>
      </Card>

      {achievementsQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading achievements…
        </div>
      ) : null}

      {achievementsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Unable to load achievements</p>
              <p>
                {achievementsQuery.error instanceof Error
                  ? achievementsQuery.error.message
                  : "Unexpected error fetching achievements."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void achievementsQuery.refetch();
            }}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {achievementsQuery.isSuccess && achievementsQuery.data.items.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">No matching achievements</CardTitle>
            <CardDescription>
              Try switching the category or status filter to explore the full catalog.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {achievementsQuery.isSuccess && achievementsQuery.data.items.length > 0 ? (
        <section aria-label="Achievement Catalog" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {achievementsQuery.data.items.map((achievement) => {
            const isUnlocked = achievement.status === "unlocked";
            const isLocked = achievement.status === "locked";
            return (
              <Card
                key={achievement.key}
                className={
                  isUnlocked
                    ? "border-success/40 bg-success-soft/20"
                    : isLocked
                      ? "opacity-80"
                      : undefined
                }
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
                        {isUnlocked ? (
                          <Trophy className="h-4 w-4 text-success" aria-hidden="true" />
                        ) : isLocked ? (
                          <Lock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        ) : (
                          <Award className="h-4 w-4 text-primary" aria-hidden="true" />
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <CardTitle className="text-base">{achievement.title}</CardTitle>
                        <CardDescription>{achievement.description}</CardDescription>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge variant={isUnlocked ? "success" : "secondary"}>
                      {formatStatusLabel(achievement.status)}
                    </Badge>
                    <Badge variant="secondary">{formatCategoryLabel(achievement.category)}</Badge>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-2 pb-4">
                  <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {achievement.current_value} / {achievement.target_value} {achievement.unit}
                    </span>
                    <span className="font-semibold text-foreground">
                      {achievement.percent_complete}%
                    </span>
                  </div>
                  <div
                    className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label={`${achievement.title} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={achievement.percent_complete}
                  >
                    <div
                      className={
                        isUnlocked
                          ? "h-full rounded-full bg-success transition-all"
                          : "h-full rounded-full bg-primary transition-all"
                      }
                      style={{ width: `${Math.min(100, achievement.percent_complete)}%` }}
                    />
                  </div>
                  {achievement.unlocked_at ? (
                    <p className="text-xs text-muted-foreground">
                      Unlocked {formatUnlockDate(achievement.unlocked_at)}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
