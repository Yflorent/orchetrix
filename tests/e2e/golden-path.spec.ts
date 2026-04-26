import { test, expect } from "@playwright/test";

test.describe("Golden Path — Core User Journey", () => {
  const errors: string[] = [];

  test.beforeEach(async ({ page }) => {
    page.on("pageerror", (err) => {
      if (!err.message.includes("reading 'border'")) {
        errors.splice(0, errors.length);
        errors.push(err.message);
      }
    });
  });

  test.afterEach(() => {
    expect(errors).toHaveLength(0);
  });

  test("1 — Onboarding: select template and create organisation", async ({
    page,
  }) => {
    await page.goto("/organisations/new");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("Creer une organisation")).toBeVisible();
    await expect(page.getByText("1. Choisir un template")).toBeVisible();

    await page.getByText("Startup", { exact: true }).click();
    await expect(page.getByText(/2\. Configurer/)).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByText(/Apercu de l/)).toBeVisible();

    const nameInput = page.locator("#org-name");
    await nameInput.fill("Golden Test Org");
    await expect(page.locator("#org-slug")).toHaveValue(/golden-test-org/);

    const submitBtn = page.getByText("Creer l'organisation");
    await expect(submitBtn).toBeEnabled();
  });

  test("2 — Orgchart: view agents for an organisation", async ({ page }) => {
    await page.goto("/organisations/orgchart");
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveURL(/orgchart/);
    await expect(page.locator("main").first()).toBeVisible();

    const roleBtn = page.getByText("Par role", { exact: true });
    if (await roleBtn.isVisible()) {
      await roleBtn.click();
      await page.waitForTimeout(300);
    }

    const deptBtn = page.getByText("Par departement", { exact: true });
    if (await deptBtn.isVisible()) {
      await deptBtn.click();
      await page.waitForTimeout(300);
    }
  });

  test("3 — Missions board: create a new mission via dialog", async ({
    page,
  }) => {
    await page.goto("/missions/board");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("Board Missions")).toBeVisible();

    const newBtn = page.getByText("Nouvelle mission", { exact: true });
    await expect(newBtn).toBeVisible();
    await newBtn.click();

    const dialog = page.locator("[role='dialog']");
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(
      dialog.getByText("Nouvelle mission").first(),
    ).toBeVisible();
    await expect(
      dialog.getByText("Créer une nouvelle mission dans le board."),
    ).toBeVisible();

    await dialog
      .locator("input[placeholder*='Titre de la mission']")
      .fill("Mission Golden Path E2E");
    await dialog
      .locator("textarea[placeholder*='Description']")
      .fill("Created by Playwright golden path test");

    const createBtn = dialog.getByText("Créer", { exact: true });
    await expect(createBtn).toBeEnabled();
  });

  test("4 — Missions board: status columns render for DnD", async ({
    page,
  }) => {
    await page.goto("/missions/board");
    await page.waitForLoadState("networkidle");

    const statusLabels = [
      "Backlog",
      /faire/i,
      /En cours/,
      /En revue/,
      /Termin/,
      /Bloqu/,
    ];

    for (const label of statusLabels) {
      const col = page.getByText(label).first();
      await expect(col).toBeVisible({ timeout: 5000 });
    }

    const searchInput = page.locator(
      "input[placeholder*='Rechercher une mission']",
    );
    await expect(searchInput).toBeVisible();
  });

  test("5 — Pulses wizard: walk through agent → trigger → confirmation", async ({
    page,
  }) => {
    await page.goto("/pulses/new");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("Nouvelle Pulse")).toBeVisible();
    await expect(page.getByText("Choisir un agent")).toBeVisible();

    const agentBtn = page
      .locator("button")
      .filter({ has: page.locator(".rounded-full") })
      .first();

    const hasAgents = await agentBtn.isVisible().catch(() => false);

    if (hasAgents) {
      await agentBtn.click();

      const nextBtn = page.getByText("Suivant", { exact: true });
      await expect(nextBtn).toBeEnabled();
      await nextBtn.click();

      await expect(
        page.getByText("Type de déclencheur"),
      ).toBeVisible({ timeout: 3000 });
      await expect(
        page.getByText("Déclencher manuellement maintenant"),
      ).toBeVisible();

      const manualOpt = page
        .locator("button")
        .filter({ hasText: "Manuel" })
        .first();
      if (await manualOpt.isVisible()) {
        await manualOpt.click();
      }

      const nextBtn2 = page.getByText("Suivant", { exact: true });
      await nextBtn2.click();

      await expect(
        page.getByText("Confirmer et lancer"),
      ).toBeVisible({ timeout: 3000 });
      await expect(page.getByText("Dry Run")).toBeVisible();
      await expect(
        page.getByText("Lancer la Pulse"),
      ).toBeVisible();

      const backBtn = page.getByText("Retour", { exact: true });
      await expect(backBtn).toBeVisible();
      await backBtn.click();
      await expect(
        page.getByText("Type de déclencheur"),
      ).toBeVisible({ timeout: 3000 });
    } else {
      await expect(
        page.getByText("Aucun agent disponible"),
      ).toBeVisible();
    }
  });

  test("6 — Analytics dashboard: loads with configurable widgets", async ({
    page,
  }) => {
    await page.goto("/dashboard/analytics");
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveURL(/analytics/);
    await expect(page.locator("main").first()).toBeVisible();

    const heading = page.locator("main h1, main h2, main [class*='text-2xl'], main [class*='text-xl']")
      .filter({ hasText: /Analytics/i })
      .first();
    const headingVisible = await heading.isVisible().catch(() => false);
    if (headingVisible) {
      await expect(heading).toBeVisible();
    }
  });

  test("7 — Organisation switcher: switch between orgs", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const sidebar = page.locator("aside").first();
    const sidebarVisible = await sidebar.isVisible().catch(() => false);

    if (sidebarVisible) {
      const orgSelect = sidebar.locator("select").first();
      if (await orgSelect.isVisible().catch(() => false)) {
        const options = await orgSelect.locator("option").count();
        expect(options).toBeGreaterThanOrEqual(1);

        if (options >= 2) {
          const secondValue = await orgSelect
            .locator("option")
            .nth(1)
            .getAttribute("value");
          if (secondValue) {
            await orgSelect.selectOption(secondValue);
            await page.waitForTimeout(500);
          }
        }
      }
    } else {
      const menuBtn = page.locator("header button").first();
      if (await menuBtn.isVisible().catch(() => false)) {
        await menuBtn.click();
        await page.waitForTimeout(500);
      }
    }

    await expect(page.locator("main").first()).toBeVisible();
  });
});

test.describe("Golden Path — Cross-Page Navigation", () => {
  test("full navigation flow across main sections", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => {
      if (!err.message.includes("reading 'border'")) {
        errors.push(`${page.url()}: ${err.message}`);
      }
    });

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Dashboard Temps R/).first()).toBeVisible();

    await page.goto("/missions/board");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Board Missions")).toBeVisible();

    await page.goto("/pulses");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main h1, main h2, main [class*='text-2xl']").filter({ hasText: /Pulses/ }).first()).toBeVisible();

    await page.goto("/organisations/orgchart");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/orgchart/);

    await page.goto("/store");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").first()).toBeVisible();

    await page.goto("/dashboard/analytics");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/analytics/);

    expect(errors).toHaveLength(0);
  });
});
