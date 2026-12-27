import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AchievementListResponse,
  ApiError,
  type FetchAchievementsParams,
} from "../api/client";
import { AchievementsView } from "../features/achievements/AchievementsView";

const mockFetchAchievements =
  vi.fn<(params?: FetchAchievementsParams) => Promise<AchievementListResponse>>();

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    fetchAchievements: (params?: FetchAchievementsParams) => mockFetchAchievements(params),
  };
});

const catalogKg: AchievementListResponse = {
  display_unit: "kg",
  total_count: 14,
  unlocked_count: 1,
  in_progress_count: 1,
  locked_count: 12,
  items: [
    {
      key: "first_session",
      title: "First Step",
      description: "Log your very first Habit session.",
      category: "milestone",
      domain: "any",
      status: "unlocked",
      current_value: 2,
      target_value: 1,
      unit: "sessions",
      percent_complete: 100,
      unlocked_at: "2026-12-26T12:00:00Z",
    },
    {
      key: "kb_volume_500kg",
      title: "First Half-Ton",
      description: "Lift 500 kg of cumulative Kettlebell volume.",
      category: "volume",
      domain: "kettlebell",
      status: "in_progress",
      current_value: 250,
      target_value: 500,
      unit: "kg",
      percent_complete: 50,
      unlocked_at: null,
    },
    {
      key: "streak_7d",
      title: "Week Warrior",
      description: "Reach a 7-day streak on any Habit.",
      category: "streak",
      domain: "any",
      status: "locked",
      current_value: 0,
      target_value: 7,
      unit: "days",
      percent_complete: 0,
      unlocked_at: null,
    },
  ],
};

function renderAchievementsView() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AchievementsView asOfDate="2026-12-26" />
    </QueryClientProvider>,
  );
}

describe("AchievementsView", () => {
  beforeEach(() => {
    mockFetchAchievements.mockReset();
  });

  it("renders unlocked, in-progress, and locked achievements, supports filters and kg/lb toggle, with zero manual unlock controls", async () => {
    const user = userEvent.setup();
    mockFetchAchievements.mockImplementation(async (params) => {
      if (params?.display_unit === "lb") {
        return {
          ...catalogKg,
          display_unit: "lb",
          items: [
            {
              key: "kb_volume_500kg",
              title: "First Half-Ton",
              description: "Lift 500 kg of cumulative Kettlebell volume.",
              category: "volume",
              domain: "kettlebell",
              status: "in_progress",
              current_value: 551.16,
              target_value: 1102.31,
              unit: "lb",
              percent_complete: 50,
              unlocked_at: null,
            },
          ],
        };
      }
      return catalogKg;
    });

    renderAchievementsView();

    expect(await screen.findByText("First Step")).toBeInTheDocument();
    expect(screen.getByText("1 / 14")).toBeInTheDocument();
    expect(screen.getByText("250 / 500 kg")).toBeInTheDocument();
    expect(screen.getByText("Week Warrior")).toBeInTheDocument();
    const catalog = screen.getByRole("region", { name: "Achievement Catalog" });
    expect(within(catalog).queryAllByRole("button")).toHaveLength(0);

    // Filter by category and status
    const categoryGroup = screen.getByRole("group", { name: "Category filter" });
    await user.click(within(categoryGroup).getByRole("button", { name: "Volume" }));
    await waitFor(() => {
      expect(mockFetchAchievements).toHaveBeenCalledWith({
        as_of_date: "2026-12-26",
        display_unit: "kg",
        category: "volume",
      });
    });

    // Toggle to lb -> server refetch
    await user.click(screen.getByRole("button", { name: "lb" }));
    expect(await screen.findByText("551.16 / 1102.31 lb")).toBeInTheDocument();
  });

  it("surfaces error alert and retries on failure", async () => {
    const user = userEvent.setup();
    mockFetchAchievements
      .mockRejectedValueOnce(new ApiError("Achievements unavailable", 500))
      .mockResolvedValueOnce(catalogKg);

    renderAchievementsView();

    expect(await screen.findByRole("alert")).toHaveTextContent(/achievements unavailable/i);
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText("First Step")).toBeInTheDocument();
  });
});
