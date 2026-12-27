import {
  AlertCircle,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Dumbbell,
  History,
  ListChecks,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { useState } from "react";
import { useAchievementsQuery, useHealthQuery } from "./api/queries";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { AchievementsView } from "./features/achievements/AchievementsView";
import { TodayDashboard } from "./features/dashboard/TodayDashboard";
import { HabitsView } from "./features/habits/HabitsView";
import { HistoryView } from "./features/history/HistoryView";
import { ReadingView } from "./features/reading/ReadingView";
import { RoutinesView } from "./features/routines/RoutinesView";
import { getLocalIsoDate } from "./lib/date";
import { cn } from "./lib/utils";

type NavTab = "today" | "routines" | "reading" | "habits" | "history" | "achievements";

const NAV_ITEMS: ReadonlyArray<{
  id: Exclude<NavTab, "achievements">;
  label: string;
  icon: typeof CalendarCheck2;
}> = [
  { id: "today", label: "Today", icon: CalendarCheck2 },
  { id: "routines", label: "Routines", icon: Dumbbell },
  { id: "reading", label: "Reading", icon: BookOpen },
  { id: "habits", label: "Habits", icon: ListChecks },
  { id: "history", label: "History", icon: History },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("today");
  const asOfDate = getLocalIsoDate();
  const healthQuery = useHealthQuery();
  const achievementsQuery = useAchievementsQuery({ as_of_date: asOfDate });

  const isHealthy =
    healthQuery.isSuccess && healthQuery.data.status === "ok" && healthQuery.data.database === "ok";

  const healthErrorMessage = healthQuery.isError
    ? healthQuery.error instanceof Error
      ? healthQuery.error.message
      : "Unable to reach the backend health endpoint."
    : healthQuery.isSuccess && !isHealthy
      ? "Backend reported a degraded status."
      : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Habits App
            </h1>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <Button
                    key={item.id}
                    variant={isActive ? "default" : "outline"}
                    size="sm"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setActiveTab(item.id)}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Button>
                );
              })}
            </nav>
          </div>

          <section className="flex items-center gap-2" aria-label="System Health">
            <Button
              variant={activeTab === "achievements" ? "default" : "outline"}
              size="sm"
              aria-label="Achievements"
              aria-current={activeTab === "achievements" ? "page" : undefined}
              onClick={() => setActiveTab("achievements")}
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold">
                {achievementsQuery.isSuccess
                  ? `${achievementsQuery.data.unlocked_count}/${achievementsQuery.data.total_count}`
                  : "Badges"}
              </span>
            </Button>

            {healthQuery.isPending ? (
              <Badge variant="secondary" role="status" aria-live="polite">
                Checking…
              </Badge>
            ) : isHealthy ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Healthy</span>
              </Badge>
            ) : (
              <Badge variant="destructive">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unavailable</span>
              </Badge>
            )}

            {healthQuery.isSuccess ? (
              <span className="text-xs text-muted-foreground">
                {healthQuery.data.version} · {healthQuery.data.environment}
              </span>
            ) : null}

            <Button
              variant="outline"
              size="sm"
              aria-label="Refresh status"
              title="Refresh status"
              onClick={() => {
                void healthQuery.refetch();
              }}
              disabled={healthQuery.isFetching}
            >
              <RefreshCw
                className={healthQuery.isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"}
                aria-hidden="true"
              />
              <span className="sr-only">Refresh status</span>
            </Button>
          </section>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pb-24 pt-5 sm:px-6 md:pb-10">
        {healthErrorMessage !== null ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <p className="font-semibold">Backend health check failed</p>
              <p>{healthErrorMessage}</p>
            </div>
          </div>
        ) : null}

        {activeTab === "today" ? (
          <TodayDashboard
            asOfDate={asOfDate}
            onNavigateToHabits={() => setActiveTab("habits")}
            onNavigateToAchievements={() => setActiveTab("achievements")}
          />
        ) : null}

        {activeTab === "routines" ? (
          <RoutinesView
            asOfDate={asOfDate}
            onNavigateToHabits={() => setActiveTab("habits")}
            onNavigateToAchievements={() => setActiveTab("achievements")}
          />
        ) : null}

        {activeTab === "reading" ? (
          <ReadingView
            asOfDate={asOfDate}
            onNavigateToHabits={() => setActiveTab("habits")}
            onNavigateToAchievements={() => setActiveTab("achievements")}
          />
        ) : null}

        {activeTab === "habits" ? <HabitsView asOfDate={asOfDate} /> : null}

        {activeTab === "history" ? <HistoryView asOfDate={asOfDate} /> : null}

        {activeTab === "achievements" ? <AchievementsView asOfDate={asOfDate} /> : null}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-sm md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1 px-1.5 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  "flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
