import { test, expect } from "@playwright/test";

test.describe("Organisation Creation", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/organisations/new");
    await page.waitForLoadState("networkidle");
  });

  test("displays creation page with heading and template cards", async ({
    page,
  }) => {
    await expect(page.getByText("Creer une organisation")).toBeVisible();
    await expect(
      page.getByText("Choisissez un template pour demarrer"),
    ).toBeVisible();
    await expect(page.getByText("1. Choisir un template")).toBeVisible();

    for (const template of ["Startup", "Agence", "Enterprise"]) {
      await expect(page.getByText(template, { exact: true })).toBeVisible();
    }
  });

  test("selecting Startup template reveals configuration form", async ({
    page,
  }) => {
    await page.getByText("Startup", { exact: true }).click();

    await expect(page.getByText(/2\. Configurer/)).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByText(/Apercu de l/)).toBeVisible();
    await expect(
      page.locator("input, form, [role='form']").first(),
    ).toBeVisible({ timeout: 5000 });
  });

  test("selecting Agence template reveals configuration form", async ({
    page,
  }) => {
    await page.getByText("Agence", { exact: true }).click();

    await expect(page.getByText(/2\. Configurer/)).toBeVisible({
      timeout: 5000,
    });
  });

  test("selecting Enterprise template reveals configuration form", async ({
    page,
  }) => {
    await page.getByText("Enterprise", { exact: true }).click();

    await expect(page.getByText(/2\. Configurer/)).toBeVisible({
      timeout: 5000,
    });
  });

  test("switching between templates updates the preview", async ({ page }) => {
    await page.getByText("Startup", { exact: true }).click();
    await page.waitForTimeout(300);

    await page.getByText("Enterprise", { exact: true }).click();
    await page.waitForTimeout(300);

    await expect(page.getByText(/Apercu de l/)).toBeVisible();
  });

  test("orgchart page loads", async ({ page }) => {
    await page.goto("/organisations/orgchart");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/orgchart/);
  });

  test("no console errors during template selection flow", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    for (const template of ["Startup", "Agence", "Enterprise"]) {
      await page.getByText(template, { exact: true }).click();
      await page.waitForTimeout(300);
    }

    expect(errors).toHaveLength(0);
  });
});
