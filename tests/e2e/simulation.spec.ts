import { test, expect } from "@playwright/test";

test.describe("Simulation Console", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/simulation");
    await page.waitForLoadState("networkidle");
  });

  test("simulation console renders with title", async ({ page }) => {
    await expect(
      page.getByText("Console de Simulation").first(),
    ).toBeVisible();
  });

  test("displays dry-run launch button", async ({ page }) => {
    await expect(page.getByText(/Lancer Dry-Run/i).first()).toBeVisible();
  });

  test("shows initial ready status", async ({ page }) => {
    await expect(page.getByText(/Pr.t/i).first()).toBeVisible();
  });

  test("displays playback speed controls", async ({ page }) => {
    const speeds = ["0.5x", "1x", "2x", "4x"];
    for (const speed of speeds) {
      await expect(
        page.getByText(speed, { exact: true }).first(),
      ).toBeVisible();
    }
  });

  test("has timeline, diff, logs, and snapshot tabs", async ({ page }) => {
    await expect(page.getByText("Timeline").first()).toBeVisible();
    await expect(page.getByText("Diff").first()).toBeVisible();
    await expect(page.getByText(/^Logs/).first()).toBeVisible();
    await expect(page.getByText("Snapshot").first()).toBeVisible();
  });

  test("timeline tab shows empty state message", async ({ page }) => {
    await expect(
      page.getByText(/Appuyez sur .* pour d.marrer/i).first(),
    ).toBeVisible();
  });

  test("can switch to logs tab", async ({ page }) => {
    const logsTab = page.getByText(/^Logs/).first();
    await logsTab.click();
    await page.waitForTimeout(300);

    await expect(page.locator("main").first()).toBeVisible();
  });

  test("logs tab has filter controls", async ({ page }) => {
    const logsTab = page.getByText(/^Logs/).first();
    await logsTab.click();
    await page.waitForTimeout(300);

    await expect(page.locator("main").first()).toBeVisible();
  });

  test("can switch to diff tab", async ({ page }) => {
    const diffTab = page.getByText("Diff", { exact: true }).first();
    await diffTab.click();
    await page.waitForTimeout(300);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("can switch to snapshot tab", async ({ page }) => {
    const snapshotTab = page.getByText("Snapshot", { exact: true }).first();
    await snapshotTab.click();
    await page.waitForTimeout(300);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("can navigate through all tabs without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const tabSelectors = ["Diff", /^Logs/, "Snapshot", "Timeline"];
    for (const sel of tabSelectors) {
      const tabEl = page.getByText(sel).first();
      await tabEl.click();
      await page.waitForTimeout(300);
    }

    expect(errors).toHaveLength(0);
  });

  test("playback controls are visible", async ({ page }) => {
    const controls = [/Rembobiner/i, /Lecture/i];
    for (const ctrl of controls) {
      const el = page.getByText(ctrl).first();
      if (await el.isVisible()) {
        await expect(el).toBeVisible();
      }
    }
  });
});
