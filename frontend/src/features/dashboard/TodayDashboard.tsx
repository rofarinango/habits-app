import {
  AlertCircle,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Flame,
  Plus,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { useState } from "react";
import type {
  Achievement,
  Book,
  DashboardHabitItem,
  Habit,
  ReadingSessionCreatedResponse,
  SessionLogCreatedResponse,
} from "../../api/client";
import { useDashboardQuery } from "../../api/queries";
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
import { AchievementUnlockBanner } from "../achievements/AchievementUnlockBanner";
import { LogReadingDialog } from "../reading/LogReadingDialog";
import { LogSessionDialog } from "./LogSessionDialog";

export interface TodayDashboardProps {
  asOfDate: string;
  onNavigateToHabits: () => void;
  onNavigateToAchievements?: () => void;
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

function formatQuantity(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
}

export function TodayDashboard({
  asOfDate,
  onNavigateToHabits,
  onNavigateToAchievements,
}: TodayDashboardProps) {
  const dashboardQuery = useDashboardQuery(asOfDate);
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [recentFeedback, setRecentFeedback] = useState<string | null>(null);
  const [newlyUnlocked, setNewlyUnlocked] = useState<Achievement[]>([]);

  function handleSessionLogged(habit: Habit, result: SessionLogCreatedResponse) {
    const streakCount = result.streak.current_streak;
    const unitLabel = streakCount === 1 ? "day" : "days";
    setRecentFeedback(
      `Logged ${habit.name} · Current streak: ${streakCount} ${unitLabel}${
        result.streak.completed_today ? " (completed today)" : ""
      }.`,
    );
    if (result.newly_unlocked_achievements && result.newly_unlocked_achievements.length > 0) {
      setNewlyUnlocked(result.newly_unlocked_achievements);
    }
  }

  function handleReadingLogged(result: ReadingSessionCreatedResponse) {
    const streakCount = result.streak.current_streak;
    const unitLabel = streakCount === 1 ? "day" : "days";
    const completionNote = result.book.status === "completed" ? " · Book completed!" : "";
    setRecentFeedback(
      `Logged ${result.book.title} · Current streak: ${streakCount} ${unitLabel}${completionNote}`,
    );
    if (result.newly_unlocked_achievements && result.newly_unlocked_achievements.length > 0) {
      setNewlyUnlocked(result.newly_unlocked_achievements);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Today Summary">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck2 className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>Today</span>
            </CardTitle>
            <Badge variant="secondary">{dashboardQuery.data?.as_of_date ?? asOfDate}</Badge>
          </div>
          <CardDescription>
            Plan &amp; trigger your daily habits. Progress and streaks are derived live from your
            immutable Session/Log history.
          </CardDescription>
        </CardHeader>

        {dashboardQuery.isSuccess ? (
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Scheduled Done
              </p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {dashboardQuery.data.summary.completed_today_count} /{" "}
                {dashboardQuery.data.summary.scheduled_today_count}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Active Habits
              </p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {dashboardQuery.data.summary.total_active_habits}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Workout Today
              </p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {dashboardQuery.data.summary.today_workout_minutes} min
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Recent Logs
              </p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {dashboardQuery.data.recent_sessions.length}
              </p>
            </div>
          </CardContent>
        ) : null}
      </Card>

      {newlyUnlocked.length > 0 ? (
        <AchievementUnlockBanner
          achievements={newlyUnlocked}
          onDismiss={() => setNewlyUnlocked([])}
          onViewAchievements={onNavigateToAchievements}
        />
      ) : null}

      {recentFeedback !== null ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-success/20 bg-success-soft p-3.5 text-sm font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{recentFeedback}</span>
        </div>
      ) : null}

      {dashboardQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading today&apos;s habits…
        </div>
      ) : null}

      {dashboardQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Unable to load Today dashboard</p>
              <p>
                {dashboardQuery.error instanceof Error
                  ? dashboardQuery.error.message
                  : "Unexpected error fetching dashboard."}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void dashboardQuery.refetch();
            }}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {dashboardQuery.isSuccess && dashboardQuery.data.today_habits.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No active habits yet</CardTitle>
            <CardDescription>
              Create your first Habit to start recording immutable Session/Log entries and building
              streaks.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button onClick={onNavigateToHabits} className="w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create your first habit</span>
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      {dashboardQuery.isSuccess && dashboardQuery.data.today_habits.length > 0 ? (
        <section aria-label="Today Habits" className="flex flex-col gap-3">
          {dashboardQuery.data.today_habits.map((item: DashboardHabitItem) => {
            const { habit } = item;
            return (
              <Card key={habit.id}>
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
                      {item.completed_today ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Completed today</span>
                        </Badge>
                      ) : item.is_scheduled_today ? (
                        <Badge variant="default">Scheduled today</Badge>
                      ) : (
                        <Badge variant="secondary">Rest day</Badge>
                      )}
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
                        Today: {formatQuantity(item.today_quantity_total)} /{" "}
                        {formatQuantity(habit.target_value)}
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
                  <Button
                    onClick={() => setSelectedHabit(habit)}
                    variant={item.completed_today ? "outline" : "default"}
                    className="w-full sm:w-auto"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Log Session</span>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </section>
      ) : null}

      {dashboardQuery.isSuccess && dashboardQuery.data.active_books.length > 0 ? (
        <section aria-label="Currently Reading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Currently Reading</span>
            </h2>
            <Badge variant="secondary">{dashboardQuery.data.active_books.length} active</Badge>
          </div>

          {dashboardQuery.data.active_books.map((book) => (
            <Card key={book.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <CardTitle className="text-base">{book.title}</CardTitle>
                    <CardDescription>
                      by {book.author} · {book.habit_name}
                    </CardDescription>
                  </div>
                  {book.progress.percent_complete !== null ? (
                    <Badge variant="secondary">{book.progress.percent_complete}%</Badge>
                  ) : null}
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-2 pb-3">
                <p className="text-xs text-muted-foreground">
                  {book.total_pages !== null
                    ? `${book.progress.pages_read} / ${book.total_pages} pages`
                    : `${book.progress.pages_read} pages`}
                  {book.total_chapters !== null
                    ? ` · ${book.progress.chapters_read} / ${book.total_chapters} chapters`
                    : book.progress.chapters_read > 0
                      ? ` · ${book.progress.chapters_read} chapters`
                      : ""}
                </p>
                {book.progress.percent_complete !== null ? (
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label={`${book.title} reading progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={book.progress.percent_complete}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, book.progress.percent_complete)}%` }}
                    />
                  </div>
                ) : null}
              </CardContent>

              <CardFooter className="justify-end border-t border-border pt-3">
                <Button onClick={() => setSelectedBook(book)} className="w-full sm:w-auto">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Log Reading</span>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </section>
      ) : null}

      {dashboardQuery.isSuccess ? (
        <Card aria-label="Achievements Summary">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Achievements</span>
                </CardTitle>
                <CardDescription>
                  {dashboardQuery.data.achievements_summary.unlocked_count} of{" "}
                  {dashboardQuery.data.achievements_summary.total_count} unlocked
                </CardDescription>
              </div>
              {onNavigateToAchievements ? (
                <Button variant="outline" size="sm" onClick={onNavigateToAchievements}>
                  <span>View Achievements</span>
                </Button>
              ) : null}
            </div>
          </CardHeader>
          {dashboardQuery.data.achievements_summary.recent_unlocks.length > 0 ? (
            <CardContent className="flex flex-wrap gap-1.5 pt-0">
              {dashboardQuery.data.achievements_summary.recent_unlocks.map((badge) => (
                <Badge key={badge.key} variant="success">
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  <span>{badge.title}</span>
                </Badge>
              ))}
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      <LogSessionDialog
        habit={selectedHabit}
        asOfDate={asOfDate}
        open={selectedHabit !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setSelectedHabit(null);
          }
        }}
        onLogged={handleSessionLogged}
      />

      <LogReadingDialog
        book={selectedBook}
        asOfDate={asOfDate}
        open={selectedBook !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setSelectedBook(null);
          }
        }}
        onLogged={handleReadingLogged}
      />
    </div>
  );
}
