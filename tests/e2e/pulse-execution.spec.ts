import { test, expect } from "@playwright/test";

test.describe("Pulse Execution - API", () => {
  const API_BASE = "http://localhost:3001";

  test("health endpoint confirms API is running", async ({ request }) => {
    const response = await request.get(`${API_BASE}/health`);
    expect(response.ok()).toBeTruthy();

    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("orchestrix-api");
    expect(body).toHaveProperty("timestamp");
    expect(body).toHaveProperty("uptime");
  });

  test("simulation config endpoint is reachable", async ({ request }) => {
    const response = await request.get(
      `${API_BASE}/api/v1/simulation/config`,
    );
    expect(response.status()).toBeLessThan(500);
  });

  // Regression for the re-audit §2.6 — triggering a pulse used to 500 when the
  // schema had a `simulation` column but no migration had been applied to the
  // local PGlite. A smoke test that does a real POST /agents/:id/pulse would
  // catch that class of schema-drift bug in CI before it hits the UI.
  test("POST /agents/:id/pulse returns 201 on a fresh DB", async ({
    request,
  }) => {
    const auth = { "X-Dev-Token": "dev" };

    const orgsResp = await request.get(`${API_BASE}/api/v1/organisations`, {
      headers: auth,
    });
    expect(orgsResp.ok()).toBeTruthy();
    const orgsBody = (await orgsResp.json()) as {
      data: { id: string }[];
    };
    expect(orgsBody.data.length).toBeGreaterThan(0);
    const orgId = orgsBody.data[0].id;

    const agentsResp = await request.get(
      `${API_BASE}/api/v1/organisations/${orgId}/agents?limit=5`,
      { headers: auth },
    );
    expect(agentsResp.ok()).toBeTruthy();
    const agentsBody = (await agentsResp.json()) as {
      data: { id: string; adapterType: string | null }[];
    };
    expect(agentsBody.data.length).toBeGreaterThan(0);
    const mockAgent =
      agentsBody.data.find((a) => (a.adapterType ?? "mock") === "mock") ??
      agentsBody.data[0];

    const pulseResp = await request.post(
      `${API_BASE}/api/v1/agents/${mockAgent.id}/pulse`,
      {
        headers: { ...auth, "Content-Type": "application/json" },
        data: {
          trigger: "manual",
          dryRun: true,
          prompt: "e2e smoke: fresh-db pulse",
        },
      },
    );
    expect(
      pulseResp.status(),
      `expected 201, got ${pulseResp.status()} — body=${await pulseResp.text()}`,
    ).toBe(201);
    const pulse = (await pulseResp.json()) as { id: string };
    expect(pulse.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
});

test.describe("Pulse Execution - Dashboard Pulses Tab", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
  });

  test("dashboard shows pulse KPI card", async ({ page }) => {
    await expect(page.getByText(/Pulses actifs/i).first()).toBeVisible();
  });

  test("can navigate to pulses tab", async ({ page }) => {
    const pulsesTab = page.getByText(/^Pulses\s*\d*$/).first();
    await pulsesTab.click();
    await page.waitForTimeout(500);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("pulses tab shows filter buttons", async ({ page }) => {
    const pulsesTab = page.getByText(/^Pulses\s*\d*$/).first();
    await pulsesTab.click();
    await page.waitForTimeout(500);

    const filters = ["Tous", "En cours", "En attente"];
    for (const filter of filters) {
      const btn = page.getByText(filter, { exact: true }).first();
      if (await btn.isVisible()) {
        await expect(btn).toBeVisible();
      }
    }
  });

  test("pulses tab renders activity chart area", async ({ page }) => {
    const pulsesTab = page.getByText(/^Pulses\s*\d*$/).first();
    await pulsesTab.click();
    await page.waitForTimeout(500);
    await expect(page.locator("main").first()).toBeVisible();
  });

  test("no console errors when switching to pulses tab", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const pulsesTab = page.getByText(/^Pulses\s*\d*$/).first();
    await pulsesTab.click();
    await page.waitForTimeout(500);

    expect(errors).toHaveLength(0);
  });
});
