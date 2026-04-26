import { test, expect } from "@playwright/test";

test.describe("Knowledge Explorer", () => {
  test("knowledge explorer renders", async ({ page }) => {
    await page.goto("/knowledge/explorer");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/knowledge/explorer");
    await page.waitForLoadState("networkidle");

    expect(errors).toHaveLength(0);
  });
});

test.describe("Capability Store", () => {
  test("store catalogue renders", async ({ page }) => {
    await page.goto("/store");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("installed capabilities page renders", async ({ page }) => {
    await page.goto("/store/installed");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on store", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/store");
    await page.waitForLoadState("networkidle");

    expect(errors).toHaveLength(0);
  });
});
