import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CANONICAL_ANIMATION_KEYS,
  KettlebellExerciseAnimation,
} from "../features/routines/animations/KettlebellExerciseAnimation";

const BANNED_UI_PATTERNS = [
  /\bxp\b/i,
  /\bquests?\b/i,
  /\bcombo\b/i,
  /\bbuff\b/i,
  /\bboss\b/i,
  /immutable\s+session\/log/i,
  /!/,
];

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("KettlebellExerciseAnimation", () => {
  afterEach(() => {
    mockReducedMotion(false);
  });

  it.each(CANONICAL_ANIMATION_KEYS)(
    "renders a self-hosted SVG diagram with accessible label and clean cues for %s",
    (animationKey) => {
      mockReducedMotion(false);
      const { container } = render(
        <KettlebellExerciseAnimation
          animationKey={animationKey}
          exerciseName="Test Exercise"
          formCues={["Keep spine neutral.", "Drive cleanly through hips."]}
        />,
      );

      const svg = screen.getByRole("img");
      expect(svg.tagName.toLowerCase()).toBe("svg");
      expect(screen.getByText("Keep spine neutral.")).toBeInTheDocument();
      expect(screen.getByText("Drive cleanly through hips.")).toBeInTheDocument();

      const textContent = container.textContent ?? "";
      for (const pattern of BANNED_UI_PATTERNS) {
        expect(textContent).not.toMatch(pattern);
      }
    },
  );

  it("toggles manual Pause and Play state with aria-pressed and paused CSS class", async () => {
    mockReducedMotion(false);
    const user = userEvent.setup();

    render(
      <KettlebellExerciseAnimation
        animationKey="two_hand_swing"
        exerciseName="Two-Hand Kettlebell Swing"
      />,
    );

    const stage = screen.getByTestId("kettlebell-animation-stage");
    const toggleBtn = screen.getByRole("button", {
      name: /pause two-hand kettlebell swing animation/i,
    });

    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(stage).not.toHaveClass("kb-anim-paused");

    await user.click(toggleBtn);

    const playBtn = screen.getByRole("button", {
      name: /play two-hand kettlebell swing animation/i,
    });
    expect(playBtn).toHaveAttribute("aria-pressed", "true");
    expect(stage).toHaveClass("kb-anim-paused");

    await user.click(playBtn);
    expect(
      screen.getByRole("button", { name: /pause two-hand kettlebell swing animation/i }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(stage).not.toHaveClass("kb-anim-paused");
  });

  it("renders a static reduced-motion fallback when prefers-reduced-motion is enabled", () => {
    mockReducedMotion(true);

    render(
      <KettlebellExerciseAnimation
        animationKey="goblet_squat"
        exerciseName="Goblet Squat"
        formCues={["Hold bell at chest height."]}
      />,
    );

    expect(screen.getByText(/static form diagram \(reduced motion\)/i)).toBeInTheDocument();
    expect(screen.getByTestId("kettlebell-animation-stage")).toHaveClass("kb-anim-paused");
    expect(screen.getByRole("button", { name: /pause goblet squat animation/i })).toBeDisabled();
  });

  it("degrades gracefully when animationKey is null or unknown", () => {
    const { container: nullContainer } = render(
      <KettlebellExerciseAnimation animationKey={null} exerciseName="Farmer Carry" />,
    );
    expect(nullContainer).toBeEmptyDOMElement();

    const { container: unknownContainer } = render(
      <KettlebellExerciseAnimation animationKey="unknown_move" exerciseName="Farmer Carry" />,
    );
    expect(unknownContainer).toBeEmptyDOMElement();
  });
});
