import {
  AlertCircle,
  Archive,
  BookCheck,
  BookOpen,
  CheckCircle2,
  History,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useId, useState } from "react";
import type {
  Achievement,
  Book,
  BookStatus,
  ReadingSessionCreatedResponse,
} from "../../api/client";
import {
  useArchiveBookMutation,
  useBooksQuery,
  useHabitsQuery,
  useRestoreBookMutation,
  useUpdateBookStatusMutation,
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
import { AchievementUnlockBanner } from "../achievements/AchievementUnlockBanner";
import { BookFormDialog } from "./BookFormDialog";
import { LogReadingDialog } from "./LogReadingDialog";
import { ReadingHistoryPanel } from "./ReadingHistoryPanel";

export interface ReadingViewProps {
  asOfDate: string;
  onNavigateToHabits: () => void;
  onNavigateToAchievements?: () => void;
}

type ReadingSubView = "library" | "history";
type ShelfFilter = "all" | BookStatus;

const SHELF_FILTERS: ReadonlyArray<{ id: ShelfFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "currently_reading", label: "Currently Reading" },
  { id: "queue", label: "Queue" },
  { id: "completed", label: "Completed" },
];

function formatStatusLabel(status: BookStatus): string {
  if (status === "currently_reading") {
    return "Currently Reading";
  }
  if (status === "completed") {
    return "Completed";
  }
  return "Queue";
}

function formatProgressSummary(book: Book): string {
  const parts: string[] = [];
  if (book.total_pages !== null) {
    parts.push(`${book.progress.pages_read} / ${book.total_pages} pages`);
  } else if (book.progress.pages_read > 0) {
    parts.push(`${book.progress.pages_read} pages`);
  }

  if (book.total_chapters !== null) {
    parts.push(`${book.progress.chapters_read} / ${book.total_chapters} chapters`);
  } else if (book.progress.chapters_read > 0) {
    parts.push(`${book.progress.chapters_read} chapters`);
  }

  if (parts.length === 0) {
    return "No reading sessions logged yet";
  }
  return parts.join(" · ");
}

export function ReadingView({
  asOfDate,
  onNavigateToHabits,
  onNavigateToAchievements,
}: ReadingViewProps) {
  const archiveToggleId = useId();
  const [subView, setSubView] = useState<ReadingSubView>("library");
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>("all");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [loggingBook, setLoggingBook] = useState<Book | null>(null);
  const [recentFeedback, setRecentFeedback] = useState<string | null>(null);
  const [newlyUnlocked, setNewlyUnlocked] = useState<Achievement[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const booksQuery = useBooksQuery({
    include_archived: includeArchived,
    ...(shelfFilter !== "all" ? { status: shelfFilter } : {}),
  });
  const readingHabitsQuery = useHabitsQuery({
    domain: "reading",
    include_archived: false,
    as_of_date: asOfDate,
  });

  const statusMutation = useUpdateBookStatusMutation();
  const archiveMutation = useArchiveBookMutation();
  const restoreMutation = useRestoreBookMutation();

  const readingHabits = readingHabitsQuery.data?.items ?? [];
  const hasReadingHabits = readingHabits.length > 0;
  const isMutating =
    statusMutation.isPending || archiveMutation.isPending || restoreMutation.isPending;

  function openAddDialog() {
    setEditingBook(null);
    setFormOpen(true);
  }

  function openEditDialog(book: Book) {
    setEditingBook(book);
    setFormOpen(true);
  }

  async function handleStatusChange(book: Book, nextStatus: BookStatus) {
    setActionError(null);
    try {
      const updated = await statusMutation.mutateAsync({
        bookId: book.id,
        body: { status: nextStatus },
      });
      if (updated.newly_unlocked_achievements && updated.newly_unlocked_achievements.length > 0) {
        setNewlyUnlocked(updated.newly_unlocked_achievements);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to update book status.");
    }
  }

  async function handleArchive(book: Book) {
    setActionError(null);
    try {
      await archiveMutation.mutateAsync(book.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to archive book.");
    }
  }

  async function handleRestore(book: Book) {
    setActionError(null);
    try {
      await restoreMutation.mutateAsync(book.id);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to restore book.");
    }
  }

  function handleReadingLogged(result: ReadingSessionCreatedResponse) {
    const streakCount = result.streak.current_streak;
    const dayLabel = streakCount === 1 ? "day" : "days";
    const completionNote = result.book.status === "completed" ? " · Book completed!" : "";
    setRecentFeedback(
      `Logged ${result.book.title} · Current streak: ${streakCount} ${dayLabel}${completionNote}`,
    );
    if (result.newly_unlocked_achievements && result.newly_unlocked_achievements.length > 0) {
      setNewlyUnlocked(result.newly_unlocked_achievements);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="Reading Header">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Reading</span>
              </CardTitle>
              <CardDescription>
                Manage your personal library shelves, log pages or chapters, and build lasting
                reading streaks.
              </CardDescription>
            </div>
            <Button onClick={openAddDialog} className="w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Book</span>
            </Button>
          </div>

          <div
            role="tablist"
            aria-label="Reading sections"
            className="mt-2 grid grid-cols-2 gap-2 sm:inline-grid sm:w-auto"
          >
            <Button
              role="tab"
              aria-selected={subView === "library"}
              variant={subView === "library" ? "default" : "outline"}
              onClick={() => setSubView("library")}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Library</span>
            </Button>
            <Button
              role="tab"
              aria-selected={subView === "history"}
              variant={subView === "history" ? "default" : "outline"}
              onClick={() => setSubView("history")}
            >
              <History className="h-4 w-4" aria-hidden="true" />
              <span>Reading History</span>
            </Button>
          </div>
        </CardHeader>

        {subView === "library" ? (
          <CardFooter className="flex-col items-stretch gap-3 border-t border-border pt-3">
            <fieldset aria-label="Shelf filter" className="flex flex-wrap gap-1.5 border-0 p-0">
              {SHELF_FILTERS.map((filter) => (
                <Button
                  key={filter.id}
                  size="sm"
                  variant={shelfFilter === filter.id ? "default" : "outline"}
                  aria-pressed={shelfFilter === filter.id}
                  onClick={() => setShelfFilter(filter.id)}
                >
                  {filter.label}
                </Button>
              ))}
            </fieldset>

            <div className="flex flex-wrap items-center justify-between gap-2">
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
              {booksQuery.isSuccess ? (
                <Badge variant="secondary">{booksQuery.data.total} total</Badge>
              ) : null}
            </div>
          </CardFooter>
        ) : null}
      </Card>

      {subView === "history" ? (
        <ReadingHistoryPanel />
      ) : (
        <>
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
          {readingHabitsQuery.isSuccess && !hasReadingHabits ? (
            <Card aria-label="Reading Habit Required">
              <CardHeader>
                <CardTitle className="text-base">Create a Reading Habit first</CardTitle>
                <CardDescription>
                  Books in your personal library attach to an active Reading Habit so every logged
                  session automatically updates your reading streak.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button onClick={onNavigateToHabits} className="w-full sm:w-auto">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Reading Habit</span>
                </Button>
              </CardFooter>
            </Card>
          ) : null}

          {actionError !== null ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          ) : null}

          {booksQuery.isPending ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
            >
              Loading personal library…
            </div>
          ) : null}

          {booksQuery.isError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-destructive/20 bg-destructive-soft p-5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Unable to load books</p>
                  <p>
                    {booksQuery.error instanceof Error
                      ? booksQuery.error.message
                      : "Unexpected error fetching books."}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  void booksQuery.refetch();
                }}
                className="w-full sm:w-auto"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            </div>
          ) : null}

          {booksQuery.isSuccess && booksQuery.data.items.length === 0 && hasReadingHabits ? (
            <Card>
              <CardHeader>
                <CardTitle>No books found</CardTitle>
                <CardDescription>
                  {shelfFilter !== "all"
                    ? `No books on the ${formatStatusLabel(shelfFilter)} shelf.`
                    : "Add your first book manually to start tracking reading sessions."}
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button onClick={openAddDialog} className="w-full sm:w-auto">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Book</span>
                </Button>
              </CardFooter>
            </Card>
          ) : null}

          {booksQuery.isSuccess && booksQuery.data.items.length > 0 ? (
            <section aria-label="Book Library" className="flex flex-col gap-3">
              {booksQuery.data.items.map((book) => (
                <Card key={book.id} className={book.is_archived ? "opacity-80" : undefined}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <CardTitle className="text-base">{book.title}</CardTitle>
                        <CardDescription>by {book.author}</CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={book.status === "completed" ? "success" : "secondary"}>
                          {formatStatusLabel(book.status)}
                        </Badge>
                        <Badge variant="secondary">{book.habit_name}</Badge>
                        {book.is_archived ? <Badge variant="destructive">Archived</Badge> : null}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-col gap-2.5 pb-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
                      <span>{formatProgressSummary(book)}</span>
                      {book.progress.percent_complete !== null ? (
                        <span className="font-semibold text-foreground">
                          {book.progress.percent_complete}%
                        </span>
                      ) : null}
                    </div>

                    {book.progress.percent_complete !== null ? (
                      <div
                        className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-label={`${book.title} progress`}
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

                    {book.notes ? (
                      <p className="text-xs text-muted-foreground">{book.notes}</p>
                    ) : null}
                  </CardContent>

                  <CardFooter className="flex-col items-stretch justify-between gap-3 border-t border-border pt-3 sm:flex-row sm:items-center">
                    <p className="text-xs text-muted-foreground">
                      {book.progress.sessions_count}{" "}
                      {book.progress.sessions_count === 1 ? "session" : "sessions"}
                      {book.progress.last_read_date
                        ? ` · Last ${book.progress.last_read_date}`
                        : ""}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {!book.is_archived && book.status !== "completed" ? (
                        <Button
                          size="sm"
                          onClick={() => setLoggingBook(book)}
                          disabled={isMutating}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Log Reading</span>
                        </Button>
                      ) : null}

                      {!book.is_archived && book.status === "queue" ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            void handleStatusChange(book, "currently_reading");
                          }}
                          disabled={isMutating}
                        >
                          <Play className="h-4 w-4" aria-hidden="true" />
                          <span>Start Reading</span>
                        </Button>
                      ) : null}

                      {!book.is_archived && book.status !== "completed" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            void handleStatusChange(book, "completed");
                          }}
                          disabled={isMutating}
                        >
                          <BookCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Mark Completed</span>
                        </Button>
                      ) : null}

                      {!book.is_archived && book.status === "completed" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            void handleStatusChange(book, "currently_reading");
                          }}
                          disabled={isMutating}
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Reopen</span>
                        </Button>
                      ) : null}

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDialog(book)}
                        disabled={isMutating}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>

                      {book.is_archived ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            void handleRestore(book);
                          }}
                          disabled={isMutating}
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Restore</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            void handleArchive(book);
                          }}
                          disabled={isMutating}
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
        </>
      )}

      <BookFormDialog
        book={editingBook}
        readingHabits={readingHabits}
        open={formOpen}
        onOpenChange={setFormOpen}
        onNavigateToHabits={onNavigateToHabits}
      />

      <LogReadingDialog
        book={loggingBook}
        asOfDate={asOfDate}
        open={loggingBook !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setLoggingBook(null);
          }
        }}
        onLogged={handleReadingLogged}
      />
    </div>
  );
}
