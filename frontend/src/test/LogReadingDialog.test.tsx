import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type Book,
  type ReadingSessionCreate,
  type ReadingSessionCreatedResponse,
} from "../api/client";
import { LogReadingDialog } from "../features/reading/LogReadingDialog";

const mockLogReadingSession =
  vi.fn<
    (
      bookId: string,
      body: ReadingSessionCreate,
      params?: { as_of_date?: string },
    ) => Promise<ReadingSessionCreatedResponse>
  >();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    logReadingSession: (
      bookId: string,
      body: ReadingSessionCreate,
      params?: { as_of_date?: string },
    ) => mockLogReadingSession(bookId, body, params),
  };
});

const sampleBook: Book = {
  id: "book-1",
  habit_id: "habit-read-1",
  habit_name: "Daily Reading",
  title: "Deep Work",
  author: "Cal Newport",
  status: "currently_reading",
  total_pages: 300,
  total_chapters: 10,
  notes: null,
  started_at: "2026-12-25T08:00:00Z",
  completed_at: null,
  is_archived: false,
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-25T08:00:00Z",
  progress: {
    pages_read: 45,
    chapters_read: 0,
    sessions_count: 1,
    last_read_date: "2026-12-25",
    percent_complete: 15,
  },
};

const createdResponse: ReadingSessionCreatedResponse = {
  session: {
    id: "sess-1",
    habit_id: "habit-read-1",
    habit_name: "Daily Reading",
    habit_domain: "reading",
    habit_is_archived: false,
    logged_at: "2026-12-26T21:00:00Z",
    local_date: "2026-12-26",
    quantity: 2,
    unit: "chapters",
    notes: "Great conclusion",
    payload_json: { kind: "reading_session", book_id: "book-1" },
  },
  book: { ...sampleBook, status: "completed", completed_at: "2026-12-26T21:00:00Z" },
  streak: {
    current_streak: 4,
    longest_streak: 7,
    completed_today: true,
    total_sessions: 11,
    last_completed_date: "2026-12-26",
  },
};

function renderDialog(onLogged = vi.fn(), onOpenChange = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
    },
  });

  return {
    onLogged,
    onOpenChange,
    ...render(
      <QueryClientProvider client={queryClient}>
        <LogReadingDialog
          book={sampleBook}
          asOfDate="2026-12-26"
          open={true}
          onOpenChange={onOpenChange}
          onLogged={onLogged}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("LogReadingDialog", () => {
  beforeEach(() => {
    mockLogReadingSession.mockReset();
  });

  it("validates amount, submits chapters with mark_completed and notes, and invokes onLogged", async () => {
    const user = userEvent.setup();
    mockLogReadingSession.mockResolvedValue(createdResponse);

    const { onLogged, onOpenChange } = renderDialog();

    // Validation blocks blank quantity
    await user.click(screen.getByRole("button", { name: /save reading session/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /enter a whole number of at least 1/i,
    );
    expect(mockLogReadingSession).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/amount read/i), "2");
    await user.selectOptions(screen.getByLabelText(/^unit$/i), "chapters");
    await user.type(screen.getByLabelText(/session notes/i), "Great conclusion");
    await user.click(screen.getByLabelText(/mark book as completed/i));
    await user.click(screen.getByRole("button", { name: /save reading session/i }));

    await waitFor(() => {
      expect(mockLogReadingSession).toHaveBeenCalledWith(
        "book-1",
        {
          quantity: 2,
          unit: "chapters",
          local_date: "2026-12-26",
          notes: "Great conclusion",
          mark_completed: true,
        },
        { as_of_date: "2026-12-26" },
      );
    });
    expect(onLogged).toHaveBeenCalledWith(createdResponse);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("surfaces accessible API error alert on failure", async () => {
    const user = userEvent.setup();
    mockLogReadingSession.mockRejectedValue(
      new ApiError("Cannot log a reading session for completed book 'book-1'.", 409),
    );

    renderDialog();

    await user.type(screen.getByLabelText(/amount read/i), "25");
    await user.click(screen.getByRole("button", { name: /save reading session/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /cannot log a reading session for completed book/i,
    );
  });
});
