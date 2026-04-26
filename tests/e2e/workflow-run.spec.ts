import { test, expect } from "@playwright/test";

const API_BASE = "http://localhost:3001";
const AUTH = { "X-Dev-Token": "dev" };

/**
 * End-to-end check that the workflow execution path (introduced in Sprint E)
 * actually dispatches to an adapter and surfaces results in the run record.
 * Catches regressions from either the schema/service (workflow_runs table,
 * executeRun loop), the HTTP contract (/run endpoint, polling /workflow-runs),
 * or the adapter wiring.
 */
test.describe("Workflow execution - API", () => {
  test("POST /run → poll → completed with node results", async ({ request }) => {
    const orgsResp = await request.get(`${API_BASE}/api/v1/organisations`, {
      headers: AUTH,
    });
    expect(orgsResp.ok()).toBeTruthy();
    const orgsBody = (await orgsResp.json()) as { data: { id: string }[] };
    expect(orgsBody.data.length).toBeGreaterThan(0);
    const orgId = orgsBody.data[0].id;

    // Don't reuse seed agents — they are configured with real Claude keys
    // and would either burn quota or 429 in CI. Create a dedicated mock agent.
    const mockAgentResp = await request.post(
      `${API_BASE}/api/v1/organisations/${orgId}/agents`,
      {
        headers: { ...AUTH, "Content-Type": "application/json" },
        data: {
          name: `e2e-mock-${Date.now()}`,
          role: "ic",
          adapterType: "mock",
          adapterConfig: {},
        },
      },
    );
    expect(mockAgentResp.status()).toBe(201);
    const mockAgent = (await mockAgentResp.json()) as { id: string };

    // Create a minimal 3-node workflow: start → agent → end.
    const graph = {
      nodes: [
        {
          id: "n_start",
          type: "start",
          position: { x: 0, y: 0 },
          data: { nodeType: "start", label: "Start", config: {} },
        },
        {
          id: "n_agent",
          type: "agent",
          position: { x: 200, y: 0 },
          data: {
            nodeType: "agent",
            label: "Run agent",
            config: {
              agentId: mockAgent.id,
              description: "e2e smoke task",
            },
          },
        },
        {
          id: "n_end",
          type: "end",
          position: { x: 400, y: 0 },
          data: { nodeType: "end", label: "End", config: {} },
        },
      ],
      edges: [
        { id: "e1", source: "n_start", target: "n_agent" },
        { id: "e2", source: "n_agent", target: "n_end" },
      ],
    };

    const createResp = await request.post(
      `${API_BASE}/api/v1/organisations/${orgId}/workflow-templates`,
      {
        headers: { ...AUTH, "Content-Type": "application/json" },
        data: { name: "e2e smoke workflow", graph },
      },
    );
    expect(createResp.status()).toBe(201);
    const template = (await createResp.json()) as { id: string };

    const runResp = await request.post(
      `${API_BASE}/api/v1/organisations/${orgId}/workflow-templates/${template.id}/run`,
      {
        headers: { ...AUTH, "Content-Type": "application/json" },
        data: { input: {} },
      },
    );
    expect(runResp.status()).toBe(202);
    const run = (await runResp.json()) as { id: string };

    // Poll until terminal. Mock adapter completes in <500ms, cap at 15s to
    // tolerate cold-start + CI Windows slowness without hiding real hangs.
    const started = Date.now();
    let finalStatus = "running";
    let finalBody: {
      status: string;
      nodeResults: Record<string, { status: string }>;
    } | null = null;
    while (Date.now() - started < 15_000) {
      const poll = await request.get(
        `${API_BASE}/api/v1/organisations/${orgId}/workflow-runs/${run.id}`,
        { headers: AUTH },
      );
      expect(poll.ok()).toBeTruthy();
      finalBody = (await poll.json()) as typeof finalBody;
      finalStatus = finalBody!.status;
      if (
        finalStatus === "completed" ||
        finalStatus === "failed" ||
        finalStatus === "cancelled"
      ) {
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    expect(
      finalStatus,
      `expected completed, got ${finalStatus} — body=${JSON.stringify(finalBody)}`,
    ).toBe("completed");
    expect(finalBody!.nodeResults.n_agent?.status).toBe("completed");
    expect(finalBody!.nodeResults.n_end?.status).toBe("completed");
  });
});
