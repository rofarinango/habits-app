import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Book,
  BookCreate,
  BookListResponse,
  BookStatusResponse,
  BookStatusUpdate,
  BookUpdate,
  FetchBooksParams,
  FetchHabitsParams,
  Habit,
  HabitListResponse,
} from "../api/client";
import { ReadingView } from "../features/reading/ReadingView";

const mockFetchHabits = vi.fn<(params?: FetchHabitsParams) => Promise<HabitListResponse>>();
const mockFetchBooks = vi.fn<(params?: FetchBooksParams) => Promise<BookListResponse>>();
const mockCreateBook = vi.fn<(body: BookCreate) => Promise<Book>>();
const mockUpdateBook = vi.fn<(bookId: string, body: BookUpdate) => Promise<Book>>();
const mockUpdateBookStatus =
  vi.fn<(bookId: string, body: BookStatusUpdate) => Promise<BookStatusResponse>>();
const mockArchiveBook = vi.fn<(bookId: string) => Promise<Book>>();
const mockRestoreBook = vi.fn<(bookId: string) => Promise<Book>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchHabits: (params?: FetchHabitsParams) => mockFetchHabits(params),
    fetchBooks: (params?: FetchBooksParams) => mockFetchBooks(params),
    createBook: (body: BookCreate) => mockCreateBook(body),
    updateBook: (bookId: string, body: BookUpdate) => mockUpdateBook(bookId, body),
    updateBookStatus: (bookId: string, body: BookStatusUpdate) =>
      mockUpdateBookStatus(bookId, body),
    archiveBook: (bookId: string) => mockArchiveBook(bookId),
    restoreBook: (bookId: string) => mockRestoreBook(bookId),
  };
});

const readingHabit: Habit = {
  id: "habit-read-1",
  name: "Daily Reading",
  description: "20 pages a day",
  domain: "reading",
  frequency_type: "daily",
  target_weekdays: null,
  target_value: 20,
  unit: "pages",
  config_json: {},
  is_archived: false,
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-20T08:00:00Z",
  streak: {
    current_streak: 3,
    longest_streak: 7,
    completed_today: false,
    total_sessions: 10,
    last_completed_date: "2026-12-25",
  },
};

const queuedBook: Book = {
  id: "book-1",
  habit_id: "habit-read-1",
  habit_name: "Daily Reading",
  title: "Deep Work",
  author: "Cal Newport",
  status: "queue",
  total_pages: 300,
  total_chapters: 10,
  notes: "Focus rules",
  started_at: null,
  completed_at: null,
  is_archived: false,
  created_at: "2026-12-20T08:00:00Z",
  updated_at: "2026-12-20T08:00:00Z",
  progress: {
    pages_read: 45,
    chapters_read: 0,
    sessions_count: 1,
    last_read_date: "2026-12-25",
    percent_complete: 15,
  },
};

const archivedBook: Book = {
  ...queuedBook,
  id: "book-2",
  title: "Old Reference",
  status: "completed",
  is_archived: true,
};

function renderReadingView(onNavigateToHabits = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    onNavigateToHabits,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ReadingView asOfDate="2026-12-26" onNavigateToHabits={onNavigateToHabits} />
      </QueryClientProvider>,
    ),
  };
}

describe("ReadingView", () => {
  beforeEach(() => {
    mockFetchHabits.mockReset();
    mockFetchBooks.mockReset();
    mockCreateBook.mockReset();
    mockUpdateBook.mockReset();
    mockUpdateBookStatus.mockReset();
    mockArchiveBook.mockReset();
    mockRestoreBook.mockReset();
  });

  it("renders books with derived progress, filters by shelf, and creates a book with validation", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [readingHabit], total: 1 });
    mockFetchBooks.mockResolvedValue({ items: [queuedBook], total: 1 });
    mockCreateBook.mockResolvedValue({ ...queuedBook, id: "book-new", title: "Atomic Habits" });

    renderReadingView();

    expect(await screen.findByText("Deep Work")).toBeInTheDocument();
    expect(screen.getByText("by Cal Newport")).toBeInTheDocument();
    expect(screen.getByText("45 / 300 pages · 0 / 10 chapters")).toBeInTheDocument();
    expect(screen.getByText("15%")).toBeInTheDocument();

    // Filter by Currently Reading
    const shelfGroup = screen.getByRole("group", { name: "Shelf filter" });
    await user.click(within(shelfGroup).getByRole("button", { name: "Currently Reading" }));
    await waitFor(() => {
      expect(mockFetchBooks).toHaveBeenCalledWith({
        status: "currently_reading",
        include_archived: false,
      });
    });

    // Open Add Book dialog & validate blank title
    await user.click(screen.getByRole("button", { name: /add book/i }));
    const dialog = await screen.findByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: /save book/i }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/book title is required/i);
    expect(mockCreateBook).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(/book title/i), "Atomic Habits");
    await user.type(within(dialog).getByLabelText(/author/i), "James Clear");
    await user.type(within(dialog).getByLabelText(/total pages/i), "320");
    await user.type(within(dialog).getByLabelText(/total chapters/i), "20");
    await user.click(within(dialog).getByRole("button", { name: /save book/i }));

    await waitFor(() => {
      expect(mockCreateBook).toHaveBeenCalledWith({
        habit_id: "habit-read-1",
        title: "Atomic Habits",
        author: "James Clear",
        status: "queue",
        total_pages: 320,
        total_chapters: 20,
        notes: null,
      });
    });
  });

  it("supports status transitions, editing, archiving, and restoring books", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [readingHabit], total: 1 });
    mockFetchBooks.mockImplementation(async (params) => {
      if (params?.include_archived) {
        return { items: [queuedBook, archivedBook], total: 2 };
      }
      return { items: [queuedBook], total: 1 };
    });
    mockUpdateBookStatus.mockResolvedValue({
      ...queuedBook,
      status: "completed",
      newly_unlocked_achievements: [
        {
          key: "first_book_completed",
          title: "Cover to Cover",
          description: "Finish your first book in your personal library.",
          category: "milestone",
          domain: "reading",
          status: "unlocked",
          current_value: 1,
          target_value: 1,
          unit: "books",
          percent_complete: 100,
          unlocked_at: "2026-12-26T20:00:00Z",
        },
      ],
    });
    mockUpdateBook.mockResolvedValue({ ...queuedBook, title: "Deep Work Revised" });
    mockArchiveBook.mockResolvedValue({ ...queuedBook, is_archived: true });
    mockRestoreBook.mockResolvedValue({ ...archivedBook, is_archived: false });

    renderReadingView();
    expect(await screen.findByText("Deep Work")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /start reading/i }));
    await waitFor(() => {
      expect(mockUpdateBookStatus).toHaveBeenCalledWith("book-1", { status: "currently_reading" });
    });

    await user.click(screen.getByRole("button", { name: /mark completed/i }));
    await waitFor(() => {
      expect(mockUpdateBookStatus).toHaveBeenCalledWith("book-1", { status: "completed" });
    });
    expect(await screen.findByText("Cover to Cover")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const dialog = await screen.findByRole("dialog");
    const titleInput = within(dialog).getByLabelText(/book title/i);
    await user.clear(titleInput);
    await user.type(titleInput, "Deep Work Revised");
    await user.click(within(dialog).getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateBook).toHaveBeenCalledWith("book-1", {
        title: "Deep Work Revised",
        author: "Cal Newport",
        total_pages: 300,
        total_chapters: 10,
        notes: "Focus rules",
      });
    });

    await user.click(screen.getByRole("button", { name: /^archive$/i }));
    await waitFor(() => {
      expect(mockArchiveBook).toHaveBeenCalledWith("book-1");
    });

    await user.click(screen.getByLabelText(/include archived/i));
    expect(await screen.findByText("Old Reference")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^restore$/i }));
    await waitFor(() => {
      expect(mockRestoreBook).toHaveBeenCalledWith("book-2");
    });
  });

  it("guides the user to create a Reading Habit when none exists yet", async () => {
    const user = userEvent.setup();
    mockFetchHabits.mockResolvedValue({ items: [], total: 0 });
    mockFetchBooks.mockResolvedValue({ items: [], total: 0 });

    const { onNavigateToHabits } = renderReadingView();

    expect(await screen.findByText(/create a reading habit first/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /create reading habit/i }));
    expect(onNavigateToHabits).toHaveBeenCalledTimes(1);
  });
});
