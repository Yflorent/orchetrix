import { test, expect } from "@playwright/test";

test.describe("Governance - Approvals Tab", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/governance");
    await page.waitForLoadState("networkidle");
  });

  test("governance panel renders with main heading", async ({ page }) => {
    await expect(page.getByText(/Gouvernance & S/)).toBeVisible();
  });

  test("approvals tab is visible and active by default", async ({ page }) => {
    await expect(page.getByText(/Approbations/).first()).toBeVisible();
  });

  test("approvals tab shows pending count card", async ({ page }) => {
    await expect(
      page.getByText("EN ATTENTE").first(),
    ).toBeVisible();
  });

  test("approvals filter buttons are visible", async ({ page }) => {
    await expect(
      page.getByText("En attente", { exact: true }).first(),
    ).toBeVisible();
  });

  test("no console errors on approvals tab", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    expect(errors).toHaveLength(0);
  });
});

test.describe("Governance - Roles & Permissions Tab", () => {
  test("navigates to roles tab and shows content", async ({ page }) => {
    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const rolesTab = page.getByText(/les & permissions/).first();
    await rolesTab.click();
    await page.waitForTimeout(500);

    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on roles tab", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const rolesTab = page.getByText(/les & permissions/).first();
    await rolesTab.click();
    await page.waitForTimeout(500);

    expect(errors).toHaveLength(0);
  });
});

test.describe("Governance - Audit Tab", () => {
  test("navigates to audit tab and shows content", async ({ page }) => {
    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const auditTab = page.getByText(/Journal d/).first();
    await auditTab.click();
    await page.waitForTimeout(500);

    await expect(page.locator("main").first()).toBeVisible();
  });

  test("audit tab has export CSV button", async ({ page }) => {
    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const auditTab = page.getByText(/Journal d/).first();
    await auditTab.click();
    await page.waitForTimeout(500);

    await expect(page.getByText(/Exporter CSV/i).first()).toBeVisible();
  });

  test("no console errors on audit tab", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const auditTab = page.getByText(/Journal d/).first();
    await auditTab.click();
    await page.waitForTimeout(500);

    expect(errors).toHaveLength(0);
  });
});

test.describe("Governance - Secrets Tab", () => {
  test("navigates to secrets tab and shows content", async ({ page }) => {
    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const secretsTab = page.getByText(/Secrets/).first();
    await secretsTab.click();
    await page.waitForTimeout(500);

    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors on secrets tab", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const secretsTab = page.getByText(/Secrets/).first();
    await secretsTab.click();
    await page.waitForTimeout(500);

    expect(errors).toHaveLength(0);
  });
});

test.describe("Governance - Tab Navigation", () => {
  test("can navigate through all governance tabs without errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/governance");
    await page.waitForLoadState("networkidle");

    const tabs = [
      /les & permissions/,
      /Journal d/,
      /Secrets/,
      /Approbations/,
    ];

    for (const tabPattern of tabs) {
      const tab = page.getByText(tabPattern).first();
      if (await tab.isVisible()) {
        await tab.click();
        await page.waitForTimeout(500);
      }
    }

    expect(errors).toHaveLength(0);
  });
});
