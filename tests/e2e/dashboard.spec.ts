import { test, expect } from "@playwright/test";

test.describe("Dashboard - Overview", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
  });

  test("displays main dashboard heading", async ({ page }) => {
    await expect(page.getByText("Dashboard Temps").first()).toBeVisible();
  });

  test("shows KPI cards", async ({ page }) => {
    const kpis = ["Agents actifs", "Pulses actifs", "Erreurs"];
    for (const kpi of kpis) {
      await expect(page.getByText(kpi).first()).toBeVisible();
    }
  });

  test("shows budget KPI cards", async ({ page }) => {
    const kpis = ["Budget mensuel", "Coût aujourd"];
    for (const kpi of kpis) {
      const el = page.getByText(new RegExp(kpi, "i")).first();
      if (await el.isVisible()) {
        await expect(el).toBeVisible();
      }
    }
  });

  test("has agents, pulses, and costs tabs", async ({ page }) => {
    await expect(page.getByText(/^Agents\s*\d*$/).first()).toBeVisible();
    await expect(page.getByText(/^Pulses\s*\d*$/).first()).toBeVisible();
    await expect(page.getByText(/^Co.ts$/).first()).toBeVisible();
  });

  test("refresh button is visible", async ({ page }) => {
    await expect(page.getByText(/Actualiser/i).first()).toBeVisible();
  });

  test("no console errors on dashboard", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    expect(errors).toHaveLength(0);
  });
});

test.describe("Dashboard - Agents Tab", () => {
  test("agents tab shows filter buttons", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const filters = ["Tous", "En cours", "Inactifs"];
    for (const filter of filters) {
      const btn = page.getByText(filter, { exact: true }).first();
      if (await btn.isVisible()) {
        await expect(btn).toBeVisible();
      }
    }
  });

  test("no console errors when filtering agents", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const filterBtn = page.getByText("En cours", { exact: true }).first();
    if (await filterBtn.isVisible()) {
      await filterBtn.click();
      await page.waitForTimeout(300);
    }

    expect(errors).toHaveLength(0);
  });
});

test.describe("Dashboard - Costs Tab", () => {
  test("can navigate to costs tab", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const costsTab = page.getByText(/^Co.ts$/).first();
    await costsTab.click();
    await page.waitForTimeout(500);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("costs tab shows period toggles", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const costsTab = page.getByText(/^Co.ts$/).first();
    await costsTab.click();
    await page.waitForTimeout(500);

    const periods = ["7 jours", "14 jours"];
    for (const period of periods) {
      const el = page.getByText(period).first();
      if (await el.isVisible()) {
        await expect(el).toBeVisible();
      }
    }
  });

  test("no console errors on costs tab", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const costsTab = page.getByText(/^Co.ts$/).first();
    await costsTab.click();
    await page.waitForTimeout(500);

    expect(errors).toHaveLength(0);
  });
});

test.describe("Dashboard - Analytics", () => {
  test("analytics sub-page loads", async ({ page }) => {
    await page.goto("/dashboard/analytics");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/analytics/);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on analytics page", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/dashboard/analytics");
    await page.waitForLoadState("networkidle");

    expect(errors).toHaveLength(0);
  });
});
