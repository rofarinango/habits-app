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
  destination: "Today" | "Routines" | "Reading" | "Habits" | "History",
) {
  const nav = page.getByRole("navigation", {
    name: isMobile ? "Mobile navigation" : "Primary navigation",
  });
  const button = nav.getByRole("button", { name: destination });
  await tapOrClick(button, isMobile);
}

test.describe("Phase 4 Achievements engine and domain extensibility", () => {
  test("tracks a new simple habit type, triggers multi-category permanent achievements, and reviews the catalog in kg and lb", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile-chromium";
    const meditationHabit = `Morning Meditation (${testInfo.project.name})`;
    const kbHabit = `KB Achievements (${testInfo.project.name})`;
    const kbRoutine = `Half-Ton Routine (${testInfo.project.name})`;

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
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    // 1. Criterion #4 (Domain Extensibility): create a brand-new simple habit type (Meditation)
    await navigateTo(page, isMobile, "Habits");
    await tapOrClick(page.getByRole("button", { name: /new habit/i }), isMobile);
    const habitDialog = page.getByRole("dialog");
    await habitDialog.getByLabel(/^name$/i).fill(meditationHabit);
    await habitDialog.getByLabel(/description/i).fill("10 minutes quiet breathwork");
    await habitDialog.getByLabel(/daily target/i).fill("10");
    await habitDialog.getByLabel(/unit/i).fill("min");

    const createMeditation = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/habits") &&
        response.request().method() === "POST" &&
        !response.url().includes("/archive"),
    );
    await habitDialog.getByRole("button", { name: /create habit/i }).click();
    expect((await createMeditation).status()).toBe(201);
    await expect(habitDialog).toBeHidden();

    // Also create a Kettlebell habit to guarantee >= 500 kg volume unlock
    await tapOrClick(page.getByRole("button", { name: /new habit/i }), isMobile);
    await expect(habitDialog).toBeVisible();
    await habitDialog.getByLabel(/^name$/i).fill(kbHabit);
    await habitDialog.getByLabel(/domain/i).selectOption("kettlebell");

    const createKbHabit = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/habits") &&
        response.request().method() === "POST" &&
        !response.url().includes("/archive"),
    );
    await habitDialog.getByRole("button", { name: /create habit/i }).click();
    expect((await createKbHabit).status()).toBe(201);
    await expect(habitDialog).toBeHidden();

    // 2. Log Meditation session from Today -> proves generic habit streaks & Achievements work
    await navigateTo(page, isMobile, "Today");
    const meditationCard = page.locator("section[aria-label='Today Habits'] > div", {
      hasText: meditationHabit,
    });
    await expect(meditationCard).toBeVisible();

    await tapOrClick(meditationCard.getByRole("button", { name: /log session/i }), isMobile);
    const logDialog = page.getByRole("dialog");
    await logDialog.getByLabel(/quantity/i).fill("10");

    const logMeditation = page.waitForResponse(
      (response) => response.url().includes("/sessions") && response.request().method() === "POST",
    );
    await logDialog.getByRole("button", { name: /save session/i }).click();
    expect((await logMeditation).status()).toBe(201);
    await expect(logDialog).toBeHidden();

    await expect(meditationCard.getByText("Completed today")).toBeVisible();
    await expect(meditationCard.getByText("1d streak")).toBeVisible();

    // 3. Complete a 520 kg Kettlebell workout -> triggers milestone, streak, and volume unlocks
    await navigateTo(page, isMobile, "Routines");
    await tapOrClick(page.getByRole("button", { name: /new routine/i }), isMobile);
    const routineDialog = page.getByRole("dialog");
    await routineDialog.getByLabel(/kettlebell habit/i).selectOption({ label: kbHabit });
    await routineDialog.getByLabel(/routine name/i).fill(kbRoutine);
    await routineDialog.getByLabel(/exercise 1 name/i).fill("Two-Hand Swings");
    await routineDialog.getByLabel(/^sets$/i).fill("2");
    await routineDialog.getByLabel(/^reps$/i).fill("10");
    await routineDialog.getByLabel(/^weight$/i).fill("26");

    const createRoutine = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/routines") &&
        response.request().method() === "POST" &&
        !response.url().includes("/sessions"),
    );
    await routineDialog.getByRole("button", { name: /create routine/i }).click();
    expect((await createRoutine).status()).toBe(201);
    await expect(routineDialog).toBeHidden();

    const routineCard = page.locator("section[aria-label='Routine Templates'] > div", {
      hasText: kbRoutine,
    });
    await tapOrClick(routineCard.getByRole("button", { name: /start workout/i }), isMobile);
    const completeWorkout = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/routines/") &&
        response.url().includes("/sessions") &&
        response.request().method() === "POST",
    );
    await tapOrClick(page.getByRole("button", { name: /finish & save workout/i }), isMobile);
    expect((await completeWorkout).status()).toBe(201);
    await expect(page.getByRole("heading", { name: "Workout Complete" })).toBeVisible();

    // 4. Open Achievements catalog via header Trophy button and verify all 3 categories unlocked
    const trophyButton = page.getByRole("button", { name: "Achievements", exact: true });
    await tapOrClick(trophyButton, isMobile);
    await expect(page.getByRole("heading", { name: "Achievements", exact: true })).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const catalog = page.locator("section[aria-label='Achievement Catalog']");
    // Zero manual unlock controls inside the catalog
    await expect(catalog.getByRole("button")).toHaveCount(0);

    // Filter to Unlocked and verify milestone, streak, and volume badges all have timestamps
    const statusGroup = page.getByRole("group", { name: "Status filter" });
    await tapOrClick(statusGroup.getByRole("button", { name: "Unlocked" }), isMobile);

    for (const title of ["First Step", "Iron Debut", "Spark", "First Half-Ton"]) {
      const card = catalog.locator("> div", { hasText: title });
      await expect(card).toBeVisible();
      await expect(card.getByText("Unlocked", { exact: true })).toBeVisible();
      await expect(card.getByText(/unlocked /i)).toBeVisible();
    }

    // Toggle kg -> lb and verify server-converted volume threshold renders
    const lbResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/achievements") &&
        response.url().includes("display_unit=lb") &&
        response.request().method() === "GET",
    );
    await tapOrClick(page.getByRole("button", { name: "lb", exact: true }), isMobile);
    expect((await lbResponse).status()).toBe(200);
    await expect(catalog.locator("> div", { hasText: "First Half-Ton" })).toContainText(
      "1102.31 lb",
    );

    // 5. Reload and verify Today Achievements summary card reflects persisted unlocks
    await page.reload();
    const todayAchievements = page.locator("div[aria-label='Achievements Summary']");
    await expect(todayAchievements).toBeVisible();
    await expect(todayAchievements).toContainText(/of 14 unlocked/i);
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
