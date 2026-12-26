import { expect, test } from "@playwright/test";

test.describe("Health vertical slice", () => {
  test("renders live backend health status and supports manual refresh without errors", async ({
    page,
  }, testInfo) => {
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

    const initialHealthResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/health") && response.request().method() === "GET",
    );

    await page.goto("/");

    const firstResponse = await initialHealthResponse;
    expect(firstResponse.status()).toBe(200);
    const firstPayload = (await firstResponse.json()) as {
      status: string;
      database: string;
      version: string;
      environment: string;
    };
    expect(firstPayload.status).toBe("ok");
    expect(firstPayload.database).toBe("ok");

    await expect(page.getByRole("heading", { name: "Habits App" })).toBeVisible();
    await expect(page.getByText("Healthy")).toBeVisible();
    await expect(page.getByText(firstPayload.version)).toBeVisible();
    await expect(page.getByText(firstPayload.environment)).toBeVisible();

    const refreshButton = page.getByRole("button", { name: /refresh status/i });
    await expect(refreshButton).toBeVisible();
    await expect(refreshButton).toBeEnabled();

    if (testInfo.project.name === "mobile-chromium") {
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

      const box = await refreshButton.boundingBox();
      expect(box).not.toBeNull();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }

    const refreshedHealthResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/health") && response.request().method() === "GET",
    );

    if (testInfo.project.name === "mobile-chromium") {
      await refreshButton.tap();
    } else {
      await refreshButton.click();
    }

    const secondResponse = await refreshedHealthResponse;
    expect(secondResponse.status()).toBe(200);
    await expect(page.getByText("Healthy")).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
