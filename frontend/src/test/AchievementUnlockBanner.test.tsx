import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Achievement } from "../api/client";
import { AchievementUnlockBanner } from "../features/achievements/AchievementUnlockBanner";

const sampleUnlocks: Achievement[] = [
  {
    key: "first_session",
    title: "First Step",
    description: "Log your very first Habit session.",
    category: "milestone",
    domain: "any",
    status: "unlocked",
    current_value: 1,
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
    status: "unlocked",
    current_value: 512,
    target_value: 500,
    unit: "kg",
    percent_complete: 100,
    unlocked_at: "2026-12-26T12:00:00Z",
  },
];

describe("AchievementUnlockBanner", () => {
  it("renders nothing when achievements list is empty", () => {
    const { container } = render(<AchievementUnlockBanner achievements={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders newly unlocked achievements and supports open and dismiss actions", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const onViewAchievements = vi.fn();

    render(
      <AchievementUnlockBanner
        achievements={sampleUnlocks}
        onDismiss={onDismiss}
        onViewAchievements={onViewAchievements}
      />,
    );

    expect(screen.getByRole("status", { name: "Achievement Unlocked" })).toHaveTextContent(
      "2 Achievements Unlocked!",
    );
    expect(screen.getByText("First Step")).toBeInTheDocument();
    expect(screen.getByText("First Half-Ton")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /open achievements/i }));
    expect(onViewAchievements).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /dismiss achievement notification/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
