import { test, expect } from "@playwright/test";

test.describe("Workflow", () => {
  test("workflow page renders", async ({ page }) => {
    await page.goto("/workflow");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/workflow");
    await page.waitForLoadState("networkidle");

    expect(errors).toHaveLength(0);
  });
});

test.describe("Activity Heatmap", () => {
  test("activity heatmap renders", async ({ page }) => {
    await page.goto("/activity/heatmap");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/activity/heatmap");
    await page.waitForLoadState("networkidle");

    expect(errors).toHaveLength(0);
  });
});
