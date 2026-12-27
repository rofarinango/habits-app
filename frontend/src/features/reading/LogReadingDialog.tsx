import { AlertCircle } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import type { Book, ReadingSessionCreatedResponse, ReadingUnit } from "../../api/client";
import { useLogReadingSessionMutation } from "../../api/queries";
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

export interface LogReadingDialogProps {
  book: Book | null;
  asOfDate: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogged?: (result: ReadingSessionCreatedResponse) => void;
}

export function LogReadingDialog({
  book,
  asOfDate,
  open,
  onOpenChange,
  onLogged,
}: LogReadingDialogProps) {
  const unitId = useId();
  const quantityId = useId();
  const notesId = useId();
  const completedId = useId();

  const [unit, setUnit] = useState<ReadingUnit>("pages");
  const [quantityText, setQuantityText] = useState("");
  const [notes, setNotes] = useState("");
  const [markCompleted, setMarkCompleted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const mutation = useLogReadingSessionMutation(asOfDate);

  useEffect(() => {
    if (!open) {
      return;
    }
    setUnit("pages");
    setQuantityText("");
    setNotes("");
    setMarkCompleted(false);
    setValidationError(null);
    mutation.reset();
  }, [open, mutation.reset]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!book) {
      return;
    }
    setValidationError(null);

    const parsed = Number(quantityText);
    if (quantityText.trim() === "" || !Number.isInteger(parsed) || parsed < 1 || parsed > 5000) {
      setValidationError("Enter a whole number of at least 1.");
      return;
    }

    try {
      const result = await mutation.mutateAsync({
        bookId: book.id,
        body: {
          quantity: parsed,
          unit,
          local_date: asOfDate,
          notes: notes.trim() || null,
          mark_completed: markCompleted,
        },
      });
      onLogged?.(result);
      onOpenChange(false);
    } catch {
      // Mutation error surfaces via mutation state
    }
  }

  const errorMessage =
    validationError ??
    (mutation.isError
      ? mutation.error instanceof Error
        ? mutation.error.message
        : "Unable to save reading session."
      : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log Reading{book ? `: ${book.title}` : ""}</DialogTitle>
          <DialogDescription>
            Record pages or chapters read in this session. Your reading streak and book progress
            update automatically.
          </DialogDescription>
        </DialogHeader>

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

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={quantityId}>Amount Read</Label>
              <Input
                id={quantityId}
                type="number"
                inputMode="numeric"
                min="1"
                max="5000"
                placeholder={unit === "pages" ? "e.g. 25" : "e.g. 2"}
                value={quantityText}
                onChange={(event) => setQuantityText(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={unitId}>Unit</Label>
              <select
                id={unitId}
                value={unit}
                onChange={(event) => setUnit(event.target.value as ReadingUnit)}
                className="flex min-h-11 w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              >
                <option value="pages">Pages</option>
                <option value="chapters">Chapters</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={notesId}>Session Notes (optional)</Label>
            <Textarea
              id={notesId}
              placeholder="Key takeaway, favorite chapter, or reflection…"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={2000}
            />
          </div>

          <label
            htmlFor={completedId}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-2 text-sm font-medium text-foreground"
          >
            <input
              id={completedId}
              type="checkbox"
              checked={markCompleted}
              onChange={(event) => setMarkCompleted(event.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>Mark book as completed</span>
          </label>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending} className="w-full sm:w-auto">
              {mutation.isPending ? "Saving…" : "Save Reading Session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
