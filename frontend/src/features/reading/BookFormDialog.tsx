import { AlertCircle } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import type { Book, BookStatus, Habit } from "../../api/client";
import { useCreateBookMutation, useUpdateBookMutation } from "../../api/queries";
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

export interface BookFormDialogProps {
  book: Book | null;
  readingHabits: Habit[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateToHabits?: () => void;
}

export function BookFormDialog({
  book,
  readingHabits,
  open,
  onOpenChange,
  onNavigateToHabits,
}: BookFormDialogProps) {
  const isEditing = book !== null;

  const habitSelectId = useId();
  const titleId = useId();
  const authorId = useId();
  const statusId = useId();
  const pagesId = useId();
  const chaptersId = useId();
  const notesId = useId();

  const [habitId, setHabitId] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState<BookStatus>("queue");
  const [totalPagesText, setTotalPagesText] = useState("");
  const [totalChaptersText, setTotalChaptersText] = useState("");
  const [notes, setNotes] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const createMutation = useCreateBookMutation();
  const updateMutation = useUpdateBookMutation();
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (!open) {
      return;
    }
    if (book) {
      setHabitId(book.habit_id);
      setTitle(book.title);
      setAuthor(book.author);
      setStatus(book.status);
      setTotalPagesText(book.total_pages !== null ? String(book.total_pages) : "");
      setTotalChaptersText(book.total_chapters !== null ? String(book.total_chapters) : "");
      setNotes(book.notes ?? "");
    } else {
      setHabitId(readingHabits[0]?.id ?? "");
      setTitle("");
      setAuthor("");
      setStatus("queue");
      setTotalPagesText("");
      setTotalChaptersText("");
      setNotes("");
    }
    setValidationError(null);
    createMutation.reset();
    updateMutation.reset();
  }, [open, book, readingHabits, createMutation.reset, updateMutation.reset]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!isEditing && !habitId) {
      setValidationError("Select an active Reading Habit first.");
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError("Book title is required.");
      return;
    }

    const trimmedAuthor = author.trim();
    if (!trimmedAuthor) {
      setValidationError("Author name is required.");
      return;
    }

    let parsedPages: number | null = null;
    if (totalPagesText.trim().length > 0) {
      const num = Number(totalPagesText);
      if (!Number.isInteger(num) || num < 1 || num > 50000) {
        setValidationError("Total pages must be a positive whole number.");
        return;
      }
      parsedPages = num;
    }

    let parsedChapters: number | null = null;
    if (totalChaptersText.trim().length > 0) {
      const num = Number(totalChaptersText);
      if (!Number.isInteger(num) || num < 1 || num > 5000) {
        setValidationError("Total chapters must be a positive whole number.");
        return;
      }
      parsedChapters = num;
    }

    try {
      if (book) {
        await updateMutation.mutateAsync({
          bookId: book.id,
          body: {
            title: trimmedTitle,
            author: trimmedAuthor,
            total_pages: parsedPages,
            total_chapters: parsedChapters,
            notes: notes.trim() || null,
          },
        });
      } else {
        await createMutation.mutateAsync({
          habit_id: habitId,
          title: trimmedTitle,
          author: trimmedAuthor,
          status,
          total_pages: parsedPages,
          total_chapters: parsedChapters,
          notes: notes.trim() || null,
        });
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
        : "Unable to save book."
      : null);

  const missingReadingHabit = !isEditing && readingHabits.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Book" : "Add Book"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this book's metadata without altering previously logged reading sessions."
              : "Add a book manually to your personal reading library."}
          </DialogDescription>
        </DialogHeader>

        {missingReadingHabit ? (
          <div className="mt-4 flex flex-col gap-4">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/60 p-4 text-sm text-foreground"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <p className="font-semibold">Create a Reading Habit first</p>
                <p className="text-muted-foreground">
                  Every Book links to an active Habit with domain{" "}
                  <span className="font-medium text-foreground">Reading</span> so reading sessions
                  automatically update your reading streak.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {onNavigateToHabits ? (
                <Button
                  onClick={() => {
                    onOpenChange(false);
                    onNavigateToHabits();
                  }}
                >
                  Go to Habits
                </Button>
              ) : null}
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
            {errorMessage !== null ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={habitSelectId}>Reading Habit</Label>
                {isEditing ? (
                  <Input id={habitSelectId} value={book.habit_name} disabled readOnly />
                ) : (
                  <select
                    id={habitSelectId}
                    value={habitId}
                    onChange={(event) => setHabitId(event.target.value)}
                    className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    {readingHabits.map((habit) => (
                      <option key={habit.id} value={habit.id}>
                        {habit.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {!isEditing ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={statusId}>Shelf</Label>
                  <select
                    id={statusId}
                    value={status}
                    onChange={(event) => setStatus(event.target.value as BookStatus)}
                    className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    <option value="queue">Queue</option>
                    <option value="currently_reading">Currently Reading</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={titleId}>Book Title</Label>
              <Input
                id={titleId}
                placeholder="e.g. Deep Work"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={authorId}>Author</Label>
              <Input
                id={authorId}
                placeholder="e.g. Cal Newport"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                maxLength={160}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={pagesId}>Total Pages (optional)</Label>
                <Input
                  id={pagesId}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="50000"
                  placeholder="e.g. 300"
                  value={totalPagesText}
                  onChange={(event) => setTotalPagesText(event.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={chaptersId}>Total Chapters (optional)</Label>
                <Input
                  id={chaptersId}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="5000"
                  placeholder="e.g. 10"
                  value={totalChaptersText}
                  onChange={(event) => setTotalChaptersText(event.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={notesId}>Notes (optional)</Label>
              <Textarea
                id={notesId}
                placeholder="Why you want to read this book or reading goal notes…"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
              />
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
                {isSubmitting ? "Saving…" : isEditing ? "Save Changes" : "Save Book"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
