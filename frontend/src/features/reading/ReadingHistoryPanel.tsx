import { AlertCircle, BookCheck, BookOpen, Lock, RefreshCw } from "lucide-react";
import { useReadingHistoryQuery } from "../../api/queries";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";

export function ReadingHistoryPanel() {
  const historyQuery = useReadingHistoryQuery();

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Reading Summary Header">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Reading Totals &amp; History</span>
              </CardTitle>
              <CardDescription>
                Server-derived reading totals and immutable Session/Log history across your library.
              </CardDescription>
            </div>
            <Badge variant="secondary">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Immutable</span>
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {historyQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
        >
          Loading reading history…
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
              <p className="font-semibold">Unable to load reading history</p>
              <p>
                {historyQuery.error instanceof Error
                  ? historyQuery.error.message
                  : "Unexpected error fetching reading history."}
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

      {historyQuery.isSuccess ? (
        <>
          <section aria-label="Reading Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Books Completed</CardDescription>
                <CardTitle className="text-2xl">{historyQuery.data.books_completed}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Pages Read</CardDescription>
                <CardTitle className="text-2xl">{historyQuery.data.total_pages_read}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Chapters Read</CardDescription>
                <CardTitle className="text-2xl">{historyQuery.data.total_chapters_read}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Sessions</CardDescription>
                <CardTitle className="text-2xl">{historyQuery.data.total_sessions}</CardTitle>
              </CardHeader>
            </Card>
          </section>

          {historyQuery.data.items.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">No reading sessions logged yet</CardTitle>
                <CardDescription>
                  Log pages or chapters from your Library or Today dashboard to start recording
                  immutable reading history.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <section aria-label="Reading Log Feed" className="flex flex-col gap-3">
              {historyQuery.data.items.map((entry) => (
                <Card key={entry.session_id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <CardTitle className="text-base">{entry.book_title}</CardTitle>
                        <CardDescription>
                          {entry.book_author ? `by ${entry.book_author} · ` : ""}
                          {entry.local_date} · {entry.habit_name}
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="success">
                          {entry.quantity} {entry.unit}
                        </Badge>
                        {entry.mark_completed ? (
                          <Badge variant="secondary">
                            <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Completed Book</span>
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </CardHeader>
                  {entry.notes ? (
                    <CardContent className="pt-0">
                      <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-foreground">
                        {entry.notes}
                      </p>
                    </CardContent>
                  ) : null}
                </Card>
              ))}
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
