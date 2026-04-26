import { test, expect } from "@playwright/test";

const API_BASE = "http://localhost:3001";
const AUTH = { "X-Dev-Token": "dev" };

/**
 * Regression for Sprint E @mention dispatch. Previously mesh messages with
 * "@agent" were plain text, no backend action. Now the mesh service looks up
 * the agent by name/role, invokes its adapter, and inserts an auto-response
 * in the same conversation. This test: (1) creates a conversation, (2) posts
 * a human message mentioning a known agent by name, (3) verifies that a
 * second message from the agent appears within a few seconds.
 */
test.describe("Mesh @mention dispatch", () => {
  test("human @agent message triggers auto-reply", async ({ request }) => {
    const orgsResp = await request.get(`${API_BASE}/api/v1/organisations`, {
      headers: AUTH,
    });
    const orgsBody = (await orgsResp.json()) as { data: { id: string }[] };
    const orgId = orgsBody.data[0].id;

    // Create a dedicated mock agent for the test — seed agents use the real
    // Claude adapter and would 429 / spend quota when @mentioned.
    const slug = `mockbot-${Date.now()}`;
    const agentResp = await request.post(
      `${API_BASE}/api/v1/organisations/${orgId}/agents`,
      {
        headers: { ...AUTH, "Content-Type": "application/json" },
        data: {
          name: slug,
          role: "ic",
          adapterType: "mock",
          adapterConfig: {},
        },
      },
    );
    expect(agentResp.status()).toBe(201);
    const mockAgent = (await agentResp.json()) as {
      id: string;
      name: string;
    };

    // Create conversation with the human user as participant.
    const convResp = await request.post(
      `${API_BASE}/api/v1/organisations/${orgId}/mesh/conversations`,
      {
        headers: { ...AUTH, "Content-Type": "application/json" },
        data: {
          title: "e2e mention test",
          participants: [
            { userId: "00000000-0000-4000-8000-000000000001", role: "participant" },
            { agentId: mockAgent.id, role: "participant" },
          ],
        },
      },
    );
    expect(convResp.status()).toBe(201);
    const conv = (await convResp.json()) as { id: string };

    // Post human message mentioning agent by first token of its name.
    const mentionToken = mockAgent.name.split(/\s+/)[0] ?? mockAgent.name;
    const msgResp = await request.post(
      `${API_BASE}/api/v1/organisations/${orgId}/mesh/conversations/${conv.id}/messages`,
      {
        headers: { ...AUTH, "Content-Type": "application/json" },
        data: {
          messageType: "question",
          body: `Hey @${mentionToken}, can you acknowledge?`,
        },
      },
    );
    expect(msgResp.status()).toBe(201);

    // Dispatch is fire-and-forget via setImmediate + mock adapter → should
    // appear within ~1s. Poll up to 5s to stay tolerant under CI load.
    const started = Date.now();
    let foundAgentReply = false;
    while (Date.now() - started < 5_000) {
      const listResp = await request.get(
        `${API_BASE}/api/v1/organisations/${orgId}/mesh/conversations/${conv.id}/messages?limit=20`,
        { headers: AUTH },
      );
      expect(listResp.ok()).toBeTruthy();
      const list = (await listResp.json()) as {
        items: { authorAgentId: string | null; body: string }[];
      };
      if (list.items.some((m) => m.authorAgentId === mockAgent.id)) {
        foundAgentReply = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    expect(
      foundAgentReply,
      "expected an agent auto-reply after @mention, none appeared within 5s",
    ).toBe(true);
  });
});
