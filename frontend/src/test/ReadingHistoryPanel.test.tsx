import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type FetchReadingHistoryParams,
  type ReadingHistoryResponse,
} from "../api/client";
import { ReadingHistoryPanel } from "../features/reading/ReadingHistoryPanel";

const mockFetchReadingHistory =
  vi.fn<(params?: FetchReadingHistoryParams) => Promise<ReadingHistoryResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchReadingHistory: (params?: FetchReadingHistoryParams) => mockFetchReadingHistory(params),
  };
});

const populatedHistory: ReadingHistoryResponse = {
  total_sessions: 2,
  total_pages_read: 45,
  total_chapters_read: 2,
  books_completed: 1,
  books_currently_reading: 0,
  books_in_queue: 1,
  items: [
    {
      session_id: "sess-2",
      habit_id: "habit-read-1",
      habit_name: "Daily Reading",
      book_id: "book-1",
      book_title: "Deep Work",
      book_author: "Cal Newport",
      unit: "chapters",
      quantity: 2,
      mark_completed: true,
      local_date: "2026-12-26",
      logged_at: "2026-12-26T21:00:00Z",
      notes: "Finished strong",
    },
    {
      session_id: "sess-1",
      habit_id: "habit-read-1",
      habit_name: "Daily Reading",
      book_id: "book-1",
      book_title: "Deep Work",
      book_author: "Cal Newport",
      unit: "pages",
      quantity: 45,
      mark_completed: false,
      local_date: "2026-12-25",
      logged_at: "2026-12-25T21:00:00Z",
      notes: null,
    },
  ],
};

function renderHistoryPanel() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ReadingHistoryPanel />
    </QueryClientProvider>,
  );
}

describe("ReadingHistoryPanel", () => {
  beforeEach(() => {
    mockFetchReadingHistory.mockReset();
  });

  it("renders server-computed reading totals and immutable log feed with zero edit/delete actions", async () => {
    mockFetchReadingHistory.mockResolvedValue(populatedHistory);

    renderHistoryPanel();

    expect(await screen.findByText("45")).toBeInTheDocument();
    expect(screen.getByText("2 chapters")).toBeInTheDocument();
    expect(screen.getByText("45 pages")).toBeInTheDocument();
    expect(screen.getByText("Completed Book")).toBeInTheDocument();
    expect(screen.getByText("Finished strong")).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
  });

  it("renders clean empty state when no reading sessions exist", async () => {
    mockFetchReadingHistory.mockResolvedValue({
      total_sessions: 0,
      total_pages_read: 0,
      total_chapters_read: 0,
      books_completed: 0,
      books_currently_reading: 0,
      books_in_queue: 0,
      items: [],
    });

    renderHistoryPanel();

    expect(await screen.findByText(/no reading sessions logged yet/i)).toBeInTheDocument();
  });

  it("renders accessible error alert and retries on failure", async () => {
    const user = userEvent.setup();
    mockFetchReadingHistory
      .mockRejectedValueOnce(new ApiError("Reading history unavailable", 500))
      .mockResolvedValueOnce(populatedHistory);

    renderHistoryPanel();

    expect(await screen.findByRole("alert")).toHaveTextContent(/reading history unavailable/i);
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("Finished strong")).toBeInTheDocument();
  });
});
