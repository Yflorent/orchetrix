import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../server.js";
import { getDatabase, closeDatabase, organisations } from "@orchestrix/db";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Express } from "express";

const JWT_SECRET = "orchestrix-dev-secret-change-in-production";
const __dirname = dirname(fileURLToPath(import.meta.url));

function authHeader(sub = "00000000-0000-4000-a000-000000000001") {
  const token = jwt.sign({ sub }, JWT_SECRET, { expiresIn: "1h" });
  return `Bearer ${token}`;
}

let app: Express;
let orgId: string;

beforeAll(async () => {
  const tmpDir = mkdtempSync(`${tmpdir()}/orchestrix-test-`);
  process.env.DB_MODE = "pglite";
  process.env.PGLITE_DATA_DIR = tmpDir;
  process.env.NODE_ENV = "test";

  const db = getDatabase();
  const migrationsFolder = resolve(
    __dirname,
    "../../../../../packages/db/src/migrations",
  );
  await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder });

  app = createApp();

  const [org] = await db
    .insert(organisations)
    .values({
      name: "Test Org",
      slug: "test-org-agents",
      templateType: "startup",
      settings: {},
    })
    .returning();
  orgId = org!.id;
}, 30_000);

afterAll(async () => {
  await closeDatabase();
});

describe("POST /api/v1/organisations/:orgId/agents", () => {
  it("creates an agent with default role", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "Agent Alpha", adapterType: "claude_local" });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Agent Alpha");
    expect(res.body.role).toBe("ic");
    expect(res.body.status).toBe("idle");
    expect(res.body.organisationId).toBe(orgId);
    expect(res.body.id).toBeDefined();
  });

  it("creates an agent with specific role and title", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({
        name: "Lead Agent",
        title: "Engineering Lead",
        role: "lead",
        adapterType: "openai_local",
      });

    expect(res.status).toBe(201);
    expect(res.body.role).toBe("lead");
    expect(res.body.title).toBe("Engineering Lead");
  });

  it("creates an agent with reportsTo", async () => {
    const manager = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "Manager Bot", role: "manager", adapterType: "claude_local" });

    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({
        name: "Worker Bot",
        role: "developer",
        adapterType: "claude_local",
        reportsTo: manager.body.id,
      });

    expect(res.status).toBe(201);
    expect(res.body.reportsTo).toBe(manager.body.id);
  });

  it("returns 400 for invalid reportsTo", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({
        name: "Orphan Bot",
        adapterType: "test",
        reportsTo: "00000000-0000-4000-a000-000000000099",
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("AGENT_NOT_FOUND");
  });

  it("returns 400 for missing name", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ adapterType: "test" });

    expect(res.status).toBe(400);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .send({ name: "No Auth", adapterType: "test" });

    expect(res.status).toBe(401);
  });
});

describe("GET /api/v1/organisations/:orgId/agents", () => {
  it("lists agents with pagination", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.pagination).toBeDefined();
    expect(res.body.pagination.page).toBe(1);
  });

  it("filters by role", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents?role=manager`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(
      res.body.data.every((a: { role: string }) => a.role === "manager"),
    ).toBe(true);
  });

  it("searches by name", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents?search=Alpha`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("paginates correctly", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents?page=1&limit=2`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(2);
    expect(res.body.pagination.limit).toBe(2);
  });
});

describe("GET /api/v1/agents/:id", () => {
  it("returns an agent by id", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader());

    const agent = list.body.data[0];

    const res = await request(app)
      .get(`/api/v1/agents/${agent.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(agent.id);
    expect(res.body.name).toBe(agent.name);
  });

  it("returns 404 for non-existent id", async () => {
    const res = await request(app)
      .get("/api/v1/agents/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("AGENT_NOT_FOUND");
  });

  it("returns 400 for invalid uuid", async () => {
    const res = await request(app)
      .get("/api/v1/agents/not-a-uuid")
      .set("Authorization", authHeader());

    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/v1/agents/:id", () => {
  it("updates agent name and role", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader());

    const agent = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/agents/${agent.id}`)
      .set("Authorization", authHeader())
      .send({ name: "Updated Agent", role: "lead" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Updated Agent");
    expect(res.body.role).toBe("lead");
  });

  it("rejects self-referencing reportsTo", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader());

    const agent = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/agents/${agent.id}`)
      .set("Authorization", authHeader())
      .send({ reportsTo: agent.id });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("AGENT_SELF_REPORT");
  });

  it("returns 404 for non-existent agent", async () => {
    const res = await request(app)
      .patch("/api/v1/agents/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader())
      .send({ name: "Ghost" });

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/v1/agents/:id", () => {
  it("deletes an agent", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "To Delete", adapterType: "test" });

    const res = await request(app)
      .delete(`/api/v1/agents/${create.body.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(204);
  });

  it("deleted agent returns 404 on GET", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "Also Delete", adapterType: "test" });

    await request(app)
      .delete(`/api/v1/agents/${create.body.id}`)
      .set("Authorization", authHeader());

    const res = await request(app)
      .get(`/api/v1/agents/${create.body.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });

  it("unlinks subordinates on delete", async () => {
    const mgr = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "Temp Manager", role: "manager", adapterType: "test" });

    const sub = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({
        name: "Sub Agent",
        adapterType: "test",
        reportsTo: mgr.body.id,
      });

    await request(app)
      .delete(`/api/v1/agents/${mgr.body.id}`)
      .set("Authorization", authHeader());

    const subAfter = await request(app)
      .get(`/api/v1/agents/${sub.body.id}`)
      .set("Authorization", authHeader());

    expect(subAfter.body.reportsTo).toBeNull();
  });

  it("returns 404 for non-existent agent", async () => {
    const res = await request(app)
      .delete("/api/v1/agents/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });
});

describe("GET /api/v1/agents/:id/chain-of-command", () => {
  it("returns hierarchy chain", async () => {
    const ceo = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "CEO Bot", role: "ceo", adapterType: "test" });

    const vp = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({
        name: "VP Bot",
        role: "vp",
        adapterType: "test",
        reportsTo: ceo.body.id,
      });

    const dev = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({
        name: "Dev Bot",
        role: "developer",
        adapterType: "test",
        reportsTo: vp.body.id,
      });

    const res = await request(app)
      .get(`/api/v1/agents/${dev.body.id}/chain-of-command`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.agent.id).toBe(dev.body.id);
    expect(res.body.chain).toHaveLength(2);
    expect(res.body.chain[0].id).toBe(vp.body.id);
    expect(res.body.chain[1].id).toBe(ceo.body.id);
  });

  it("returns subordinates", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents?role=vp`)
      .set("Authorization", authHeader());

    const vp = list.body.data[0];

    const res = await request(app)
      .get(`/api/v1/agents/${vp.id}/chain-of-command`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.subordinates.length).toBeGreaterThanOrEqual(1);
  });

  it("returns 404 for non-existent agent", async () => {
    const res = await request(app)
      .get(
        "/api/v1/agents/00000000-0000-4000-a000-000000000099/chain-of-command",
      )
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/v1/agents/:id/reassign", () => {
  it("reassigns an agent to a new manager", async () => {
    const newMgr = await request(app)
      .post(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader())
      .send({ name: "New Manager", role: "manager", adapterType: "test" });

    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents?role=developer`)
      .set("Authorization", authHeader());

    const dev = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/agents/${dev.id}/reassign`)
      .set("Authorization", authHeader())
      .send({ reportsTo: newMgr.body.id });

    expect(res.status).toBe(200);
    expect(res.body.reportsTo).toBe(newMgr.body.id);
  });

  it("sets reportsTo to null", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents?role=developer`)
      .set("Authorization", authHeader());

    const dev = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/agents/${dev.id}/reassign`)
      .set("Authorization", authHeader())
      .send({ reportsTo: null });

    expect(res.status).toBe(200);
    expect(res.body.reportsTo).toBeNull();
  });

  it("rejects self-assignment", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/agents`)
      .set("Authorization", authHeader());

    const agent = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/agents/${agent.id}/reassign`)
      .set("Authorization", authHeader())
      .send({ reportsTo: agent.id });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("AGENT_SELF_REPORT");
  });
});
