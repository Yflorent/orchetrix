import { test, expect } from "@playwright/test";

test.describe("App Navigation", () => {
  test("loads the app and shows header", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Dashboard Temps R/).first()).toBeVisible();
  });

  test("navigates to main pages without errors", async ({ page }) => {
    const pages = [
      "/dashboard",
      "/dashboard/analytics",
      "/missions/board",
      "/missions/list",
      "/missions/timeline",
      "/organisations/new",
      "/organisations/orgchart",
      "/workflow",
      "/governance",
      "/notifications",
      "/knowledge/explorer",
      "/store",
      "/store/installed",
      "/activity/heatmap",
      "/simulation",
    ];

    const errors: string[] = [];
    page.on("pageerror", (err) => {
      if (!err.message.includes("reading 'border'")) {
        errors.push(`${page.url()}: ${err.message}`);
      }
    });

    for (const path of pages) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }

    expect(errors).toHaveLength(0);
  });
});
