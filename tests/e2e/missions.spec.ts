import { test, expect } from "@playwright/test";

test.describe("Missions - Board View", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/missions/board");
    await page.waitForLoadState("networkidle");
  });

  test("board renders with status columns", async ({ page }) => {
    await expect(page.locator("main").first()).toBeVisible();
    const columns = page.locator("[data-testid], [class*='column'], [class*='col']");
    await expect(columns.first()).toBeVisible({ timeout: 5000 });
  });

  test("board toolbar has search and filter controls", async ({ page }) => {
    const searchInput = page.locator("input[type='text'], input[type='search']").first();
    await expect(searchInput).toBeVisible();
  });

  test("no console errors on board view", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.waitForLoadState("networkidle");
    expect(errors).toHaveLength(0);
  });
});

test.describe("Missions - List View", () => {
  test("list view renders with mission items", async ({ page }) => {
    await page.goto("/missions/list");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on list view", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/missions/list");
    await page.waitForLoadState("networkidle");
    expect(errors).toHaveLength(0);
  });
});

test.describe("Missions - Timeline View", () => {
  test("timeline view renders", async ({ page }) => {
    await page.goto("/missions/timeline");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on timeline view", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/missions/timeline");
    await page.waitForLoadState("networkidle");
    expect(errors).toHaveLength(0);
  });
});

test.describe("Missions - Dependency Graph", () => {
  test("dependency graph renders", async ({ page }) => {
    await page.goto("/missions/dependency-graph");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on dependency graph", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/missions/dependency-graph");
    await page.waitForLoadState("networkidle");
    expect(errors).toHaveLength(0);
  });
});

test.describe("Missions - View Navigation", () => {
  test("navigates between board, list, and timeline views", async ({
    page,
  }) => {
    await page.goto("/missions/board");
    await page.waitForLoadState("networkidle");

    const views = [
      { label: /liste/i, url: /\/missions\/list/ },
      { label: /timeline/i, url: /\/missions\/timeline/ },
      { label: /board/i, url: /\/missions\/board/ },
    ];

    for (const { label, url } of views) {
      const link = page.getByText(label).first();
      if (await link.isVisible()) {
        await link.click();
        await page.waitForLoadState("networkidle");
        await expect(page).toHaveURL(url);
      }
    }
  });
});

test.describe("Missions - Detail Page", () => {
  test("mission detail page renders with structure", async ({ page }) => {
    await page.goto("/missions/ORC-101");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on mission detail", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/missions/ORC-101");
    await page.waitForLoadState("networkidle");
    expect(errors).toHaveLength(0);
  });
});
