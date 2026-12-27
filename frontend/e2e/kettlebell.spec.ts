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

test.describe("Phase 2 Kettlebell routines and guided execution", () => {
  test("defines a routine, executes two guided workouts with previous-session visibility, and reviews kg/lb volume trends", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile-chromium";
    const habitName = `Kettlebell Practice (${testInfo.project.name})`;
    const routineName = `Simple & Sinister (${testInfo.project.name})`;
    const workout1Notes = `KB Workout 1 on ${testInfo.project.name}`;
    const workout2Notes = `KB Workout 2 on ${testInfo.project.name}`;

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
    await expect(page.getByRole("heading", { name: "Habits", exact: true })).toBeVisible();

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

    // 2. Navigate to Routines and create a 2-exercise Routine template
    await navigateTo(page, isMobile, "Routines");
    await expect(page.getByRole("heading", { name: "Routines", exact: true })).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    await tapOrClick(page.getByRole("button", { name: /new routine/i }), isMobile);
    const routineDialog = page.getByRole("dialog");
    await expect(routineDialog).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    await routineDialog.getByLabel(/kettlebell habit/i).selectOption({ label: habitName });
    await routineDialog.getByLabel(/routine name/i).fill(routineName);
    await routineDialog.getByLabel(/exercise 1 name/i).fill("Kettlebell Swings");

    await routineDialog.getByRole("button", { name: /add exercise/i }).click();
    await routineDialog.getByLabel(/exercise 2 name/i).fill("Turkish Get-Up");

    const setsInputs = routineDialog.getByLabel(/^sets$/i);
    const repsInputs = routineDialog.getByLabel(/^reps$/i);
    const weightInputs = routineDialog.getByLabel(/^weight$/i);

    await setsInputs.nth(0).fill("2");
    await repsInputs.nth(0).fill("10");
    await weightInputs.nth(0).fill("24");

    await setsInputs.nth(1).fill("1");
    await repsInputs.nth(1).fill("2");
    await weightInputs.nth(1).fill("16");

    const createRoutineResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/routines") &&
        response.request().method() === "POST" &&
        !response.url().includes("/sessions"),
    );
    await routineDialog.getByRole("button", { name: /create routine/i }).click();
    expect((await createRoutineResponse).status()).toBe(201);
    await expect(routineDialog).toBeHidden();

    const routineCard = page.locator("section[aria-label='Routine Templates'] > div", {
      hasText: routineName,
    });
    await expect(routineCard).toBeVisible();
    await expect(routineCard.getByText("1. Kettlebell Swings")).toBeVisible();
    await expect(routineCard.getByText("2 × 10 @ 24 kg")).toBeVisible();
    await expect(routineCard.getByText("2. Turkish Get-Up")).toBeVisible();
    await expect(routineCard.getByText("1 × 2 @ 16 kg")).toBeVisible();

    // 3. Execute Guided Workout #1 (mark sets done, switch Exercise 2 to 35 lb, add notes)
    await tapOrClick(routineCard.getByRole("button", { name: /start workout/i }), isMobile);
    await expect(page.getByText("Exercise 1 of 2")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kettlebell Swings" })).toBeVisible();
    await expect(page.getByText("Target: 2 × 10 @ 24 kg")).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    await tapOrClick(page.getByRole("button", { name: "Mark set 1 done" }), isMobile);
    await tapOrClick(page.getByRole("button", { name: "Mark set 2 done" }), isMobile);
    await expect(page.getByText("2 / 2 sets done")).toBeVisible();

    await tapOrClick(page.getByRole("button", { name: /next exercise/i }), isMobile);
    await expect(page.getByText("Exercise 2 of 2")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Turkish Get-Up" })).toBeVisible();

    await page.getByLabel("Set 1 weight").fill("35");
    await page.getByLabel("Set 1 unit").selectOption("lb");
    await tapOrClick(page.getByRole("button", { name: "Mark set 1 done" }), isMobile);
    await page.getByLabel(/workout notes/i).fill(workout1Notes);

    const workout1Response = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/routines/") &&
        response.url().includes("/sessions") &&
        response.request().method() === "POST",
    );
    await tapOrClick(page.getByRole("button", { name: /finish & save workout/i }), isMobile);
    expect((await workout1Response).status()).toBe(201);

    await expect(page.getByRole("heading", { name: "Workout Complete" })).toBeVisible();
    await expect(page.getByText("511.75 kg")).toBeVisible();
    await expect(page.getByText("1128.22 lb")).toBeVisible();
    await expect(page.getByText("1d streak")).toBeVisible();

    await tapOrClick(page.getByRole("button", { name: /back to routines/i }), isMobile);

    // 4. Start Guided Workout #2 and verify inline Previous Session displays Workout #1 actuals
    const updatedRoutineCard = page.locator("section[aria-label='Routine Templates'] > div", {
      hasText: routineName,
    });
    await expect(updatedRoutineCard.getByText(/1 completion/)).toBeVisible();

    await tapOrClick(updatedRoutineCard.getByRole("button", { name: /start workout/i }), isMobile);
    const previousSessionCard = page.locator("section[aria-label='Previous Session']");
    await expect(previousSessionCard).toBeVisible();
    await expect(previousSessionCard.getByText("Set 1: 10 × 24 kg")).toBeVisible();
    await expect(previousSessionCard.getByText("Set 2: 10 × 24 kg")).toBeVisible();

    await tapOrClick(page.getByRole("button", { name: /next exercise/i }), isMobile);
    await expect(previousSessionCard.getByText("Set 1: 2 × 35 lb")).toBeVisible();
    await page.getByLabel(/workout notes/i).fill(workout2Notes);

    const workout2Response = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/routines/") &&
        response.url().includes("/sessions") &&
        response.request().method() === "POST",
    );
    await tapOrClick(page.getByRole("button", { name: /finish & save workout/i }), isMobile);
    expect((await workout2Response).status()).toBe(201);
    await expect(page.getByRole("heading", { name: "Workout Complete" })).toBeVisible();

    // 5. Inspect Workout History & Cumulative Volume Trends in kg and lb, then verify persistence
    await tapOrClick(page.getByRole("button", { name: /view workout history/i }), isMobile);
    const completedWorkouts = page.locator("section[aria-label='Completed Workouts']");
    const historyCard1 = completedWorkouts.locator("> div", { hasText: workout1Notes });
    const historyCard2 = completedWorkouts.locator("> div", { hasText: workout2Notes });
    await expect(historyCard1).toBeVisible();
    await expect(historyCard2).toBeVisible();
    await expect(historyCard1.getByText("511.75 kg")).toBeVisible();
    await expect(
      completedWorkouts.getByRole("button", { name: /edit|delete|remove/i }),
    ).toHaveCount(0);
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const lbHistoryResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/kettlebell/history") &&
        response.url().includes("display_unit=lb") &&
        response.request().method() === "GET",
    );
    await tapOrClick(page.getByRole("button", { name: "lb", exact: true }), isMobile);
    expect((await lbHistoryResponse).status()).toBe(200);
    await expect(historyCard1.getByText("1128.22 lb")).toBeVisible();

    // Reload to prove persistence across Today and unified immutable History
    await page.reload();
    const todayCard = page.locator("section[aria-label='Today Habits'] > div", {
      hasText: habitName,
    });
    await expect(todayCard).toBeVisible();
    await expect(todayCard.getByText("Completed today")).toBeVisible();
    await expect(todayCard.getByText("1d streak")).toBeVisible();

    await navigateTo(page, isMobile, "History");
    const unifiedHistory = page.locator("section[aria-label='Session History Feed']");
    await expect(unifiedHistory.locator("> div", { hasText: workout1Notes })).toBeVisible();
    await expect(unifiedHistory.locator("> div", { hasText: workout2Notes })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
