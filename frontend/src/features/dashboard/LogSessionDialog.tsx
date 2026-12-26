import { AlertCircle } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import type { Habit, SessionLogCreatedResponse } from "../../api/client";
import { useLogSessionMutation } from "../../api/queries";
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

export interface LogSessionDialogProps {
  habit: Habit | null;
  asOfDate: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogged?: (habit: Habit, result: SessionLogCreatedResponse) => void;
}

export function LogSessionDialog({
  habit,
  asOfDate,
  open,
  onOpenChange,
  onLogged,
}: LogSessionDialogProps) {
  const dateInputId = useId();
  const quantityInputId = useId();
  const notesInputId = useId();

  const [localDate, setLocalDate] = useState(asOfDate);
  const [quantityText, setQuantityText] = useState("");
  const [notes, setNotes] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const logSessionMutation = useLogSessionMutation(asOfDate);

  useEffect(() => {
    if (open) {
      setLocalDate(asOfDate);
      setQuantityText("");
      setNotes("");
      setValidationError(null);
      logSessionMutation.reset();
    }
  }, [open, asOfDate, logSessionMutation.reset]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!habit) {
      return;
    }

    setValidationError(null);

    let parsedQuantity: number | null = null;
    const trimmedQty = quantityText.trim();
    if (trimmedQty.length > 0) {
      const numeric = Number(trimmedQty);
      if (Number.isNaN(numeric) || numeric < 0) {
        setValidationError("Quantity must be zero or a positive number.");
        return;
      }
      parsedQuantity = numeric;
    }

    try {
      const result = await logSessionMutation.mutateAsync({
        habitId: habit.id,
        body: {
          local_date: localDate || asOfDate,
          quantity: parsedQuantity,
          unit: parsedQuantity !== null ? (habit.unit ?? null) : null,
          notes: notes.trim() || null,
        },
      });
      onLogged?.(habit, result);
      onOpenChange(false);
    } catch {
      // Error surfaced via logSessionMutation.error
    }
  }

  const errorMessage =
    validationError ??
    (logSessionMutation.isError
      ? logSessionMutation.error instanceof Error
        ? logSessionMutation.error.message
        : "Unable to save session log."
      : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log Session{habit ? ` · ${habit.name}` : ""}</DialogTitle>
          <DialogDescription>
            Record an immutable Session/Log entry. Streaks recalculate automatically on the server.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {errorMessage !== null ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive-soft p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={dateInputId}>Date</Label>
            <Input
              id={dateInputId}
              type="date"
              value={localDate}
              onChange={(event) => setLocalDate(event.target.value)}
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={quantityInputId}>
              Quantity{habit?.unit ? ` (${habit.unit})` : " (optional)"}
            </Label>
            <Input
              id={quantityInputId}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder={
                habit?.target_value !== null && habit?.target_value !== undefined
                  ? `Target: ${habit.target_value}${habit.unit ? ` ${habit.unit}` : ""}`
                  : "Optional amount"
              }
              value={quantityText}
              onChange={(event) => setQuantityText(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={notesInputId}>Notes (optional)</Label>
            <Textarea
              id={notesInputId}
              placeholder="Add quick execution notes…"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={logSessionMutation.isPending}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={logSessionMutation.isPending}
              className="w-full sm:w-auto"
            >
              {logSessionMutation.isPending ? "Saving…" : "Save Session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
