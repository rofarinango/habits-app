import { expect, type Locator, type Page, test } from "@playwright/test";

async function assertNoMobileOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
}

async function assertTouchTarget(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
}

async function tapOrClick(locator: Locator, isMobile: boolean) {
  await expect(locator).toBeVisible();
  if (isMobile) {
    await assertTouchTarget(locator);
    await locator.tap();
  } else {
    await locator.click();
  }
}

async function navigateTo(
  page: Page,
  isMobile: boolean,
  destination: "Today" | "Routines" | "Habits" | "History",
) {
  const nav = page.getByRole("navigation", {
    name: isMobile ? "Mobile navigation" : "Primary navigation",
  });
  const button = nav.getByRole("button", { name: destination });
  await tapOrClick(button, isMobile);
}

test.describe("Phase 5 duration-based daily Kettlebell generator and guided animations", () => {
  test("generates a daily workout, executes with inline SVG animations and Pause/Play, logs duration, saves as routine, and honors reduced motion", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile-chromium";
    const habitName = `Daily KB (${testInfo.project.name})`;
    const dailyNotes = `Phase 5 daily session on ${testInfo.project.name}`;

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Habits App" })).toBeVisible();

    // 1. Create a kettlebell-domain Habit
    await navigateTo(page, isMobile, "Habits");
    await tapOrClick(page.getByRole("button", { name: /new habit/i }), isMobile);
    const habitDialog = page.getByRole("dialog");
    await expect(habitDialog).toBeVisible();
    await habitDialog.getByLabel(/^name$/i).fill(habitName);
    await habitDialog.getByLabel(/domain/i).selectOption("kettlebell");

    const createHabitResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/habits") &&
        response.request().method() === "POST" &&
        !response.url().includes("/archive"),
    );
    await habitDialog.getByRole("button", { name: /create habit/i }).click();
    expect((await createHabitResponse).status()).toBe(201);
    await expect(habitDialog).toBeHidden();

    // 2. Open Routines -> Daily Workout and generate a 20-minute workout
    await navigateTo(page, isMobile, "Routines");
    await expect(page.getByRole("heading", { name: "Routines", exact: true })).toBeVisible();

    const dailyTab = page.getByRole("tab", { name: /daily workout/i });
    await tapOrClick(dailyTab, isMobile);

    const generatorCard = page.getByLabel("Daily Kettlebell Workout Generator");
    await expect(generatorCard).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    // Select this project's Kettlebell habit if multiple exist
    const habitSelect = generatorCard.getByLabel(/kettlebell habit/i);
    if ((await habitSelect.count()) > 0) {
      await habitSelect.selectOption({ label: habitName });
    }

    const daily20Response = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/kettlebell/daily-workout") &&
        response.url().includes("duration_minutes=20") &&
        response.request().method() === "GET",
    );
    const preset20 = generatorCard.getByRole("button", { name: "20 min" });
    await tapOrClick(preset20, isMobile);
    expect((await daily20Response).status()).toBe(200);

    const preview = generatorCard.getByLabel("Generated Daily Workout Preview");
    await expect(preview).toContainText("(20 min)");
    await expect(preview).toContainText("4 exercises");

    // 3. Start Guided Workout and verify inline SVG animation + Pause/Play
    await tapOrClick(
      generatorCard.getByRole("button", { name: /start guided workout/i }),
      isMobile,
    );

    const animationStage = page.getByTestId("kettlebell-animation-stage");
    await expect(animationStage).toBeVisible();
    await expect(animationStage.locator("svg")).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const pauseBtn = page.getByRole("button", { name: /pause .* animation/i });
    await tapOrClick(pauseBtn, isMobile);
    await expect(animationStage).toHaveClass(/kb-anim-paused/);

    const playBtn = page.getByRole("button", { name: /play .* animation/i });
    await tapOrClick(playBtn, isMobile);
    await expect(animationStage).not.toHaveClass(/kb-anim-paused/);

    // Step through all 4 exercises and complete the daily workout
    for (let step = 0; step < 3; step += 1) {
      await tapOrClick(page.getByRole("button", { name: /next exercise/i }), isMobile);
      await expect(page.getByTestId("kettlebell-animation-stage")).toBeVisible();
    }

    await page.getByLabel(/workout notes/i).fill(dailyNotes);
    const completeResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/kettlebell/daily-workout/sessions") &&
        response.request().method() === "POST",
    );
    await tapOrClick(page.getByRole("button", { name: /finish & save workout/i }), isMobile);
    expect((await completeResponse).status()).toBe(201);

    await expect(page.getByText("Workout Complete")).toBeVisible();
    await expect(page.getByText(/20 min/)).toBeVisible();
    await expect(page.getByText(/\dd streak/)).toBeVisible();

    // 4. Review Workout History -> Daily Workout badge & 20 min duration
    await tapOrClick(page.getByRole("button", { name: /view workout history/i }), isMobile);
    await expect(page.getByText(dailyNotes)).toBeVisible();
    await expect(page.getByText("Daily Workout").first()).toBeVisible();
    await expect(page.getByText(/· 20 min/).first()).toBeVisible();

    // 5. Verify Today dashboard surfaces logged workout minutes
    await navigateTo(page, isMobile, "Today");
    await expect(page.getByText("Workout Today")).toBeVisible();
    await expect(page.getByText(/[1-9]\d* min/).first()).toBeVisible();

    // 6. Save a 10-minute generated workout as a Routine and launch it with animations
    await navigateTo(page, isMobile, "Routines");
    await tapOrClick(page.getByRole("tab", { name: /daily workout/i }), isMobile);
    const habitSelectAgain = page
      .getByLabel("Daily Kettlebell Workout Generator")
      .getByLabel(/kettlebell habit/i);
    if ((await habitSelectAgain.count()) > 0) {
      await habitSelectAgain.selectOption({ label: habitName });
    }

    const daily10Response = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/kettlebell/daily-workout") &&
        response.url().includes("duration_minutes=10") &&
        response.request().method() === "GET",
    );
    await tapOrClick(page.getByRole("button", { name: "10 min" }), isMobile);
    expect((await daily10Response).status()).toBe(200);

    const saveRoutineResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/routines") &&
        response.request().method() === "POST" &&
        !response.url().includes("/sessions"),
    );
    await tapOrClick(page.getByRole("button", { name: /save as routine/i }), isMobile);
    expect((await saveRoutineResponse).status()).toBe(201);
    await expect(page.getByRole("button", { name: /view templates/i })).toBeVisible();

    // Switch to Templates and verify the saved routine launches with inline SVG animation + reduced motion
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tapOrClick(page.getByRole("button", { name: /view templates/i }), isMobile);
    const savedRoutineCard = page
      .locator('[aria-label="Routine Templates"] > div')
      .filter({ hasText: "(10 min)" })
      .first();
    await expect(savedRoutineCard).toBeVisible();
    await tapOrClick(savedRoutineCard.getByRole("button", { name: /start workout/i }), isMobile);

    await expect(page.getByText(/static form diagram \(reduced motion\)/i)).toBeVisible();
    await expect(page.getByTestId("kettlebell-animation-stage")).toHaveClass(/kb-anim-paused/);
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
