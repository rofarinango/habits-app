import { useQuery } from "@tanstack/react-query";
import { Activity, AlertCircle, CheckCircle2, Database, RefreshCw } from "lucide-react";
import { fetchHealth } from "./api/client";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components/ui/card";

function formatTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

export function App() {
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: () => fetchHealth(),
    retry: false,
  });

  const isHealthy =
    healthQuery.isSuccess && healthQuery.data.status === "ok" && healthQuery.data.database === "ok";

  const errorMessage = healthQuery.isError
    ? healthQuery.error instanceof Error
      ? healthQuery.error.message
      : "Unable to reach the backend health endpoint."
    : healthQuery.isSuccess && !isHealthy
      ? "Backend reported a degraded status."
      : null;

  return (
    <div className="min-h-screen bg-background px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Habits App
            </h1>
            <Badge variant="secondary">Phase 0 · Foundation</Badge>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            API-first, mobile-friendly habit system foundation. Verifying live connectivity between
            the React web shell, FastAPI backend, and SQLite database.
          </p>
        </header>

        <main>
          <Card aria-label="System Health">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span>System Health</span>
                </CardTitle>

                {healthQuery.isPending ? (
                  <Badge variant="secondary">Checking…</Badge>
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
              </div>
              <CardDescription>
                Live probe via typed OpenAPI client (<code>GET /api/v1/health</code>).
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              {healthQuery.isPending ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-border bg-muted/60 p-4 text-sm text-muted-foreground"
                >
                  Checking API &amp; database status…
                </div>
              ) : null}

              {errorMessage !== null ? (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <p className="font-semibold">Backend health check failed</p>
                    <p>{errorMessage}</p>
                  </div>
                </div>
              ) : null}

              {healthQuery.isSuccess ? (
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-muted/40 p-3.5">
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      API Status
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-foreground">
                      {healthQuery.data.status}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/40 p-3.5">
                    <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      <Database className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Database (SQLite)</span>
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-foreground">
                      {healthQuery.data.database}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/40 p-3.5">
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Version
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-foreground">
                      {healthQuery.data.version}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/40 p-3.5">
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Environment
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-foreground">
                      {healthQuery.data.environment}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/40 p-3.5 sm:col-span-2">
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Last Checked
                    </dt>
                    <dd className="mt-1 break-words text-sm font-medium text-foreground">
                      {formatTimestamp(healthQuery.data.timestamp)}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </CardContent>

            <CardFooter className="justify-between border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                Single-user foundation · zero domain state in UI
              </p>
              <Button
                className="w-full sm:w-auto"
                onClick={() => {
                  void healthQuery.refetch();
                }}
                disabled={healthQuery.isFetching}
              >
                <RefreshCw
                  className={healthQuery.isFetching ? "h-4 w-4 animate-spin" : "h-4 w-4"}
                  aria-hidden="true"
                />
                <span>Refresh status</span>
              </Button>
            </CardFooter>
          </Card>
        </main>
      </div>
    </div>
  );
}

export default App;
