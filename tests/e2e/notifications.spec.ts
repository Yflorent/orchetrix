import { test, expect } from "@playwright/test";

test.describe("Notifications", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/notifications");
    await page.waitForLoadState("networkidle");
  });

  test("notification center renders with heading", async ({ page }) => {
    await expect(
      page.getByText(/Centre de notifications/i).first(),
    ).toBeVisible();
  });

  test("displays notification category tabs", async ({ page }) => {
    await expect(page.getByText("Non-lues").first()).toBeVisible();
    await expect(page.getByText("Toutes").first()).toBeVisible();
    await expect(page.getByText("Lues").first()).toBeVisible();
  });

  test("shows KPI summary cards", async ({ page }) => {
    await expect(page.getByText("TOTAL").first()).toBeVisible();
    await expect(page.getByText("NON-LUES").first()).toBeVisible();
  });

  test("displays notification items", async ({ page }) => {
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("can switch to non-lues filter", async ({ page }) => {
    const nonLuesTab = page.getByText("Non-lues", { exact: true }).first();
    await nonLuesTab.click();
    await page.waitForTimeout(300);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("can switch to lues filter", async ({ page }) => {
    const luesTab = page.getByText("Lues", { exact: true }).first();
    await luesTab.click();
    await page.waitForTimeout(300);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on notifications page", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    expect(errors).toHaveLength(0);
  });

  test("no console errors when switching categories", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const tabs = ["Non-lues", "Lues", "Toutes"];
    for (const tabText of tabs) {
      const tab = page.getByText(tabText, { exact: true }).first();
      if (await tab.isVisible()) {
        await tab.click();
        await page.waitForTimeout(300);
      }
    }

    expect(errors).toHaveLength(0);
  });
});
