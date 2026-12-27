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

test.describe("Phase 3 Reading tracker and personal library", () => {
  test("adds a book manually, logs pages and chapters, completes the book from Today, and verifies streak and immutable history", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile-chromium";
    const habitName = `Daily Reading (${testInfo.project.name})`;
    const bookTitle = `Deep Work (${testInfo.project.name})`;
    const session1Notes = `Pages session on ${testInfo.project.name}`;
    const session2Notes = `Completion chapters on ${testInfo.project.name}`;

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

    // 1. Create a reading-domain Habit
    await navigateTo(page, isMobile, "Habits");
    await expect(page.getByRole("heading", { name: "Habits", exact: true })).toBeVisible();

    await tapOrClick(page.getByRole("button", { name: /new habit/i }), isMobile);
    const habitDialog = page.getByRole("dialog");
    await expect(habitDialog).toBeVisible();
    await habitDialog.getByLabel(/^name$/i).fill(habitName);
    await habitDialog.getByLabel(/domain/i).selectOption("reading");

    const createHabitResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/habits") &&
        response.request().method() === "POST" &&
        !response.url().includes("/archive"),
    );
    await habitDialog.getByRole("button", { name: /create habit/i }).click();
    expect((await createHabitResponse).status()).toBe(201);
    await expect(habitDialog).toBeHidden();

    // 2. Navigate to Reading and manually add a Book to Queue
    await navigateTo(page, isMobile, "Reading");
    await expect(page.getByRole("heading", { name: "Reading", exact: true })).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    await tapOrClick(
      page.getByLabel("Reading Header").getByRole("button", { name: /add book/i }),
      isMobile,
    );
    const bookDialog = page.getByRole("dialog");
    await expect(bookDialog).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    await bookDialog.getByLabel(/reading habit/i).selectOption({ label: habitName });
    await bookDialog.getByLabel(/book title/i).fill(bookTitle);
    await bookDialog.getByLabel(/^author$/i).fill("Cal Newport");
    await bookDialog.getByLabel(/total pages/i).fill("300");
    await bookDialog.getByLabel(/total chapters/i).fill("10");

    const createBookResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/books") &&
        response.request().method() === "POST" &&
        !response.url().includes("/sessions"),
    );
    await bookDialog.getByRole("button", { name: /save book/i }).click();
    expect((await createBookResponse).status()).toBe(201);
    await expect(bookDialog).toBeHidden();

    const bookCard = page.locator("section[aria-label='Book Library'] > div", {
      hasText: bookTitle,
    });
    await expect(bookCard).toBeVisible();
    await expect(bookCard.getByText("Queue", { exact: true })).toBeVisible();

    // 3. Log 45 pages -> auto-promotes Queue -> Currently Reading & updates streak
    await tapOrClick(bookCard.getByRole("button", { name: /log reading/i }), isMobile);
    const logDialog1 = page.getByRole("dialog");
    await expect(logDialog1).toBeVisible();
    await logDialog1.getByLabel(/amount read/i).fill("45");
    await logDialog1.getByLabel(/session notes/i).fill(session1Notes);

    const session1Response = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/books/") &&
        response.url().includes("/sessions") &&
        response.request().method() === "POST",
    );
    await logDialog1.getByRole("button", { name: /save reading session/i }).click();
    expect((await session1Response).status()).toBe(201);
    await expect(logDialog1).toBeHidden();

    await expect(bookCard.getByText("Currently Reading", { exact: true })).toBeVisible();
    await expect(bookCard.getByText("45 / 300 pages · 0 / 10 chapters")).toBeVisible();
    await expect(bookCard.getByText("15%")).toBeVisible();

    // 4. Navigate to Today, verify active book appears under Currently Reading, log 2 chapters & mark completed
    await navigateTo(page, isMobile, "Today");
    const activeBooksSection = page.locator("section[aria-label='Currently Reading']");
    const activeBookCard = activeBooksSection.locator("> div", { hasText: bookTitle });
    await expect(activeBookCard).toBeVisible();
    await expect(activeBookCard.getByText("15%")).toBeVisible();
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    const todayHabitCard = page.locator("section[aria-label='Today Habits'] > div", {
      hasText: habitName,
    });
    await expect(todayHabitCard.getByText("Completed today")).toBeVisible();
    await expect(todayHabitCard.getByText("1d streak")).toBeVisible();

    await tapOrClick(activeBookCard.getByRole("button", { name: /log reading/i }), isMobile);
    const logDialog2 = page.getByRole("dialog");
    await expect(logDialog2).toBeVisible();
    await logDialog2.getByLabel(/amount read/i).fill("2");
    await logDialog2.getByLabel(/^unit$/i).selectOption("chapters");
    await logDialog2.getByLabel(/session notes/i).fill(session2Notes);
    await logDialog2.getByLabel(/mark book as completed/i).check();

    const session2Response = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/books/") &&
        response.url().includes("/sessions") &&
        response.request().method() === "POST",
    );
    await logDialog2.getByRole("button", { name: /save reading session/i }).click();
    expect((await session2Response).status()).toBe(201);
    await expect(logDialog2).toBeHidden();

    // Completed book clears from Today's Currently Reading list
    await expect(activeBookCard).toHaveCount(0);

    // 5. Verify Completed shelf, immutable Reading History, persistence across reload, and unified History
    await navigateTo(page, isMobile, "Reading");
    const shelfFilter = page.getByRole("group", { name: "Shelf filter" });
    await tapOrClick(shelfFilter.getByRole("button", { name: "Completed" }), isMobile);

    const completedBookCard = page.locator("section[aria-label='Book Library'] > div", {
      hasText: bookTitle,
    });
    await expect(completedBookCard).toBeVisible();
    await expect(completedBookCard.getByText("45 / 300 pages · 2 / 10 chapters")).toBeVisible();

    await tapOrClick(page.getByRole("tab", { name: /reading history/i }), isMobile);
    const readingFeed = page.locator("section[aria-label='Reading Log Feed']");
    const logEntry1 = readingFeed.locator("> div", { hasText: session1Notes });
    const logEntry2 = readingFeed.locator("> div", { hasText: session2Notes });
    await expect(logEntry1).toBeVisible();
    await expect(logEntry2).toBeVisible();
    await expect(logEntry1.getByText("45 pages")).toBeVisible();
    await expect(logEntry2.getByText("2 chapters")).toBeVisible();
    await expect(readingFeed.getByRole("button", { name: /edit|delete|remove/i })).toHaveCount(0);
    if (isMobile) {
      await assertNoMobileOverflow(page);
    }

    // Reload and confirm persistence in Today and unified History
    await page.reload();
    const reloadedHabitCard = page.locator("section[aria-label='Today Habits'] > div", {
      hasText: habitName,
    });
    await expect(reloadedHabitCard.getByText("Completed today")).toBeVisible();
    await expect(reloadedHabitCard.getByText("1d streak")).toBeVisible();

    await navigateTo(page, isMobile, "History");
    const unifiedFeed = page.locator("section[aria-label='Session History Feed']");
    await expect(unifiedFeed.locator("> div", { hasText: session1Notes })).toBeVisible();
    await expect(unifiedFeed.locator("> div", { hasText: session2Notes })).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
