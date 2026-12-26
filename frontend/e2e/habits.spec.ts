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

async function navigateTo(
  page: Page,
  isMobile: boolean,
  destination: "Today" | "Habits" | "History",
) {
  const nav = page.getByRole("navigation", {
    name: isMobile ? "Mobile navigation" : "Primary navigation",
  });
  const button = nav.getByRole("button", { name: destination });
  await expect(button).toBeVisible();
  if (isMobile) {
    await assertTouchTarget(button);
    await button.tap();
  } else {
    await button.click();
  }
}

test.describe("Phase 1 core habit loop", () => {
  test("creates a habit, logs a session, derives streak, reviews immutable history, and archives", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile-chromium";
    const habitName = `Morning Mobility (${testInfo.project.name})`;
    const sessionNotes = `Felt strong on ${testInfo.project.name}`;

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
    await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    // 1. Navigate to Habits and create a new generic daily Habit with target 15 min
    await navigateTo(page, isMobile, "Habits");
    await expect(page.getByRole("heading", { name: "Habits", exact: true })).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const newHabitButton = page.getByRole("button", { name: /new habit/i });
    await expect(newHabitButton).toBeVisible();
    if (isMobile) {
      await assertTouchTarget(newHabitButton);
      await newHabitButton.tap();
    } else {
      await newHabitButton.click();
    }

    const createDialog = page.getByRole("dialog");
    await expect(createDialog).toBeVisible();
    await createDialog.getByLabel(/^name$/i).fill(habitName);
    await createDialog.getByLabel(/description/i).fill("Joint prep and stretching");
    await createDialog.getByLabel(/daily target/i).fill("15");
    await createDialog.getByLabel(/unit/i).fill("min");

    const createResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/habits") &&
        response.request().method() === "POST" &&
        !response.url().includes("/archive"),
    );
    await createDialog.getByRole("button", { name: /create habit/i }).click();
    expect((await createResponse).status()).toBe(201);

    await expect(createDialog).toBeHidden();
    const habitListCard = page.locator("section[aria-label='Habit List'] > div", {
      hasText: habitName,
    });
    await expect(habitListCard).toBeVisible();
    await expect(habitListCard.getByText("0d streak")).toBeVisible();

    // 2. Navigate to Today, log a 15-min Session/Log, and verify server-derived streak update
    await navigateTo(page, isMobile, "Today");
    const todayCard = page.locator("section[aria-label='Today Habits'] > div", {
      hasText: habitName,
    });
    await expect(todayCard).toBeVisible();
    await expect(todayCard.getByText("Scheduled today")).toBeVisible();
    await expect(todayCard.getByText("0d streak")).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const logButton = todayCard.getByRole("button", { name: /log session/i });
    if (isMobile) {
      await assertTouchTarget(logButton);
      await logButton.tap();
    } else {
      await logButton.click();
    }

    const logDialog = page.getByRole("dialog");
    await expect(logDialog).toBeVisible();
    await logDialog.getByLabel(/quantity/i).fill("15");
    await logDialog.getByLabel(/notes/i).fill(sessionNotes);

    const logResponse = page.waitForResponse(
      (response) => response.url().includes("/sessions") && response.request().method() === "POST",
    );
    await logDialog.getByRole("button", { name: /save session/i }).click();
    expect((await logResponse).status()).toBe(201);

    await expect(logDialog).toBeHidden();
    await expect(todayCard.getByText("Completed today")).toBeVisible();
    await expect(todayCard.getByText("1d streak")).toBeVisible();
    await expect(todayCard.getByText("Today: 15 / 15 min")).toBeVisible();

    // 3. Reload page to prove SQLite persistence and server-side streak derivation
    await page.reload();
    const reloadedTodayCard = page.locator("section[aria-label='Today Habits'] > div", {
      hasText: habitName,
    });
    await expect(reloadedTodayCard).toBeVisible();
    await expect(reloadedTodayCard.getByText("Completed today")).toBeVisible();
    await expect(reloadedTodayCard.getByText("1d streak")).toBeVisible();

    // 4. Review immutable Session/Log entry in History
    await navigateTo(page, isMobile, "History");
    await expect(page.getByRole("heading", { name: "History", exact: true })).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const historyFeed = page.locator("section[aria-label='Session History Feed']");
    const historyEntry = historyFeed.locator("> div", { hasText: sessionNotes });
    await expect(historyEntry).toBeVisible();
    await expect(historyEntry.getByText(habitName)).toBeVisible();
    await expect(historyEntry.getByText("15 min")).toBeVisible();
    await expect(historyEntry.getByRole("button", { name: /edit|delete|remove/i })).toHaveCount(0);

    // 5. Archive Habit -> disappears from Today while immutable Session/Log stays in History
    await navigateTo(page, isMobile, "Habits");
    const habitToArchive = page.locator("section[aria-label='Habit List'] > div", {
      hasText: habitName,
    });
    await expect(habitToArchive).toBeVisible();

    const archiveResponse = page.waitForResponse(
      (response) => response.url().includes("/archive") && response.request().method() === "POST",
    );
    await habitToArchive.getByRole("button", { name: /^archive$/i }).click();
    expect((await archiveResponse).status()).toBe(200);
    await expect(habitToArchive).toHaveCount(0);

    await navigateTo(page, isMobile, "Today");
    await expect(
      page.locator("section[aria-label='Today Habits'] > div", { hasText: habitName }),
    ).toHaveCount(0);

    await navigateTo(page, isMobile, "History");
    const preservedEntry = page.locator("section[aria-label='Session History Feed'] > div", {
      hasText: sessionNotes,
    });
    await expect(preservedEntry).toBeVisible();
    await expect(preservedEntry.getByText("Archived")).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
