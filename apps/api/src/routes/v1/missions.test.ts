import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../server.js";
import {
  agents,
  applyMigrations,
  closeDatabase,
  getDatabase,
  getPgliteInstance,
  missionSequences,
  organisations,
  users,
} from "@orchestrix/db";
import type { Express } from "express";

const JWT_SECRET = "orchestrix-dev-secret-change-in-production";

function authHeader(sub = "00000000-0000-4000-a000-000000000001") {
  const token = jwt.sign({ sub }, JWT_SECRET, { expiresIn: "1h" });
  return `Bearer ${token}`;
}

let app: Express;
let orgId: string;

beforeAll(async () => {
  const tmpDir = mkdtempSync(`${tmpdir()}/orchestrix-test-missions-`);
  process.env.DB_MODE = "pglite";
  process.env.PGLITE_DATA_DIR = tmpDir;
  process.env.NODE_ENV = "test";

  const db = getDatabase();
  const pg = getPgliteInstance();
  if (!pg) throw new Error("Expected PGlite-backed db in tests");
  await applyMigrations(pg);

  app = createApp();

  const [org] = await db
    .insert(organisations)
    .values({
      name: "Test Org Missions",
      slug: "test-org-missions",
      templateType: "startup",
      settings: {},
    })
    .returning();
  orgId = org!.id;

  // Create test user matching the JWT sub
  await db.insert(users).values({
    id: "00000000-0000-4000-a000-000000000001",
    email: "test@orchestrix.dev",
    name: "Test User",
  });

  await db.insert(missionSequences).values({
    organisationId: orgId,
    prefix: "TST",
    lastNumber: 0,
  });

  // Create test agents for checkout tests
  const agentDefaults = { adapterConfig: {}, pulseConfig: { enabled: false, intervalSec: 3600, maxConcurrentRuns: 1 } };
  await db.insert(agents).values([
    { id: "00000000-0000-4000-a000-000000000010", organisationId: orgId, name: "Agent A", adapterType: "test", ...agentDefaults },
    { id: "00000000-0000-4000-a000-000000000011", organisationId: orgId, name: "Agent B", adapterType: "test", ...agentDefaults },
    { id: "00000000-0000-4000-a000-000000000012", organisationId: orgId, name: "Agent C", adapterType: "test", ...agentDefaults },
    { id: "00000000-0000-4000-a000-000000000013", organisationId: orgId, name: "Agent D", adapterType: "test", ...agentDefaults },
  ]);
}, 30_000);

afterAll(async () => {
  await closeDatabase();
});

describe("POST /api/v1/organisations/:orgId/missions", () => {
  it("creates a mission with auto-generated identifier", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "First Mission", description: "Test description" });

    expect(res.status).toBe(201);
    expect(res.body.title).toBe("First Mission");
    expect(res.body.description).toBe("Test description");
    expect(res.body.identifier).toBe("TST-1");
    expect(res.body.missionNumber).toBe(1);
    expect(res.body.status).toBe("todo");
    expect(res.body.priority).toBe("medium");
    expect(res.body.organisationId).toBe(orgId);
    expect(res.body.id).toBeDefined();
  });

  it("increments mission number on each creation", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Second Mission" });

    expect(res.status).toBe(201);
    expect(res.body.identifier).toBe("TST-2");
    expect(res.body.missionNumber).toBe(2);
  });

  it("creates a mission with custom priority and status", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({
        title: "Critical Mission",
        priority: "critical",
        status: "in_progress",
      });

    expect(res.status).toBe(201);
    expect(res.body.priority).toBe("critical");
    expect(res.body.status).toBe("in_progress");
  });

  it("returns 400 for missing title", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ description: "No title" });

    expect(res.status).toBe(400);
  });

  it("returns 401 without auth", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .send({ title: "No Auth" });

    expect(res.status).toBe(401);
  });
});

describe("GET /api/v1/organisations/:orgId/missions", () => {
  it("lists missions with pagination", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.pagination).toBeDefined();
    expect(res.body.pagination.page).toBe(1);
  });

  it("filters by status", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions?status=todo`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(
      res.body.data.every((m: { status: string }) => m.status === "todo"),
    ).toBe(true);
  });

  it("filters by multiple statuses", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions?status=todo,in_progress`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(
      res.body.data.every(
        (m: { status: string }) => m.status === "todo" || m.status === "in_progress",
      ),
    ).toBe(true);
  });

  it("filters by priority", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions?priority=critical`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(
      res.body.data.every((m: { priority: string }) => m.priority === "critical"),
    ).toBe(true);
  });

  it("searches by title", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions?q=Critical`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("searches by identifier", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions?q=TST-1`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("paginates correctly", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions?page=1&limit=2`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(2);
    expect(res.body.pagination.limit).toBe(2);
  });
});

describe("GET /api/v1/missions/:id", () => {
  it("returns a mission by id with labels and counts", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader());

    const mission = list.body.data[0];

    const res = await request(app)
      .get(`/api/v1/missions/${mission.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(mission.id);
    expect(res.body.title).toBe(mission.title);
    expect(res.body.labels).toBeInstanceOf(Array);
    expect(typeof res.body.dependenciesCount).toBe("number");
    expect(typeof res.body.commentsCount).toBe("number");
  });

  it("returns 404 for non-existent id", async () => {
    const res = await request(app)
      .get("/api/v1/missions/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("MISSION_NOT_FOUND");
  });

  it("returns 400 for invalid uuid", async () => {
    const res = await request(app)
      .get("/api/v1/missions/not-a-uuid")
      .set("Authorization", authHeader());

    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/v1/missions/:id", () => {
  it("updates mission title and priority", async () => {
    const list = await request(app)
      .get(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader());

    const mission = list.body.data[0];

    const res = await request(app)
      .patch(`/api/v1/missions/${mission.id}`)
      .set("Authorization", authHeader())
      .send({ title: "Updated Title", priority: "high" });

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Updated Title");
    expect(res.body.priority).toBe("high");
  });

  it("sets startedAt when transitioning to in_progress", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Start Test", status: "backlog" });

    const res = await request(app)
      .patch(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader())
      .send({ status: "in_progress" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("in_progress");
    expect(res.body.startedAt).not.toBeNull();
  });

  it("sets completedAt when transitioning to done", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Complete Test" });

    const res = await request(app)
      .patch(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader())
      .send({ status: "done" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("done");
    expect(res.body.completedAt).not.toBeNull();
  });

  it("returns 404 for non-existent mission", async () => {
    const res = await request(app)
      .patch("/api/v1/missions/00000000-0000-4000-a000-000000000099")
      .set("Authorization", authHeader())
      .send({ title: "Ghost" });

    expect(res.status).toBe(404);
  });

  it("rejects stale update when expectedUpdatedAt does not match", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Optimistic Lock Test" });

    await request(app)
      .patch(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader())
      .send({ title: "Concurrent Update A" });

    const res = await request(app)
      .patch(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader())
      .send({
        title: "Concurrent Update B",
        expectedUpdatedAt: create.body.updatedAt,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("MISSION_STALE_UPDATE");
  });

  it("accepts update when expectedUpdatedAt matches", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Fresh Update Test" });

    const res = await request(app)
      .patch(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader())
      .send({
        title: "Updated Fresh",
        expectedUpdatedAt: create.body.updatedAt,
      });

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Updated Fresh");
  });
});

describe("POST /api/v1/missions/:id/checkout", () => {
  it("locks a mission", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Checkout Test" });

    const agentId = "00000000-0000-4000-a000-000000000010";

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId });

    expect(res.status).toBe(200);
    expect(res.body.lockedBy).toBe(agentId);
    expect(res.body.lockedAt).not.toBeNull();
    expect(res.body.status).toBe("in_progress");
  });

  it("allows same agent to re-checkout", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Re-checkout Test" });

    const agentId = "00000000-0000-4000-a000-000000000011";

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId });

    expect(res.status).toBe(200);
    expect(res.body.lockedBy).toBe(agentId);
  });

  it("returns 409 when locked by another agent", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Conflict Test" });

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000012" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000013" });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("MISSION_LOCKED");
  });

  it("returns 404 for non-existent mission", async () => {
    const res = await request(app)
      .post("/api/v1/missions/00000000-0000-4000-a000-000000000099/checkout")
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    expect(res.status).toBe(404);
  });
});

describe("POST /api/v1/missions/:id/release", () => {
  it("unlocks a mission", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Release Test" });

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/release`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    expect(res.status).toBe(200);
    expect(res.body.lockedBy).toBeNull();
    expect(res.body.lockedAt).toBeNull();
    expect(res.body.checkoutRunId).toBeNull();
  });

  it("returns 409 when another agent tries to release", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Release Conflict Test" });

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/release`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000011" });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("MISSION_LOCKED");
  });

  it("succeeds silently on already-unlocked mission", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Already Unlocked Test" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/release`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    expect(res.status).toBe(200);
  });

  it("returns 404 for non-existent mission", async () => {
    const res = await request(app)
      .post("/api/v1/missions/00000000-0000-4000-a000-000000000099/release")
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    expect(res.status).toBe(404);
  });
});

describe("GET /api/v1/missions/:id - lock status indicators", () => {
  it("shows isLocked=false and lockedByAgent=null when unlocked", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Unlocked Indicator" });

    const res = await request(app)
      .get(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.isLocked).toBe(false);
    expect(res.body.lockedByAgent).toBeNull();
  });

  it("shows isLocked=true and lockedByAgent info when locked", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Locked Indicator" });

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/checkout`)
      .set("Authorization", authHeader())
      .send({ agentId: "00000000-0000-4000-a000-000000000010" });

    const res = await request(app)
      .get(`/api/v1/missions/${create.body.id}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.isLocked).toBe(true);
    expect(res.body.lockedByAgent).toBeDefined();
    expect(res.body.lockedByAgent.id).toBe("00000000-0000-4000-a000-000000000010");
    expect(res.body.lockedByAgent.name).toBe("Agent A");
  });
});

describe("POST /api/v1/missions/expire-locks", () => {
  it("returns expired count (0 when no stale locks)", async () => {
    const res = await request(app)
      .post("/api/v1/missions/expire-locks")
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.expired).toBe(0);
    expect(res.body.ids).toBeInstanceOf(Array);
  });
});

describe("GET /api/v1/missions/:id/comments", () => {
  it("returns empty comments list for new mission", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Comments Test" });

    const res = await request(app)
      .get(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data).toHaveLength(0);
    expect(res.body.pagination).toBeDefined();
  });

  it("returns 404 for non-existent mission", async () => {
    const res = await request(app)
      .get("/api/v1/missions/00000000-0000-4000-a000-000000000099/comments")
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });
});

describe("POST /api/v1/missions/:id/comments", () => {
  it("creates a comment", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Comment Create Test" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "This is a test comment" });

    expect(res.status).toBe(201);
    expect(res.body.body).toBe("This is a test comment");
    expect(res.body.missionId).toBe(create.body.id);
    expect(res.body.id).toBeDefined();
  });

  it("creates a threaded comment", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Thread Test" });

    const parent = await request(app)
      .post(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Parent comment" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Reply comment", parentId: parent.body.id });

    expect(res.status).toBe(201);
    expect(res.body.parentId).toBe(parent.body.id);
  });

  it("lists comments after creation", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "List Comments Test" });

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Comment 1" });

    await request(app)
      .post(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Comment 2" });

    const res = await request(app)
      .get(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.pagination.total).toBe(2);
  });

  it("returns 400 for empty body", async () => {
    const create = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Empty Comment Test" });

    const res = await request(app)
      .post(`/api/v1/missions/${create.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "" });

    expect(res.status).toBe(400);
  });

  it("returns 404 for non-existent mission", async () => {
    const res = await request(app)
      .post("/api/v1/missions/00000000-0000-4000-a000-000000000099/comments")
      .set("Authorization", authHeader())
      .send({ body: "Ghost comment" });

    expect(res.status).toBe(404);
  });
});

describe("Collaborative comments (mentions/reactions/edit/delete)", () => {
  async function createMissionAndComment() {
    const m = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Collab test" });
    const c = await request(app)
      .post(`/api/v1/missions/${m.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Initial body" });
    return { missionId: m.body.id as string, commentId: c.body.id as string };
  }

  it("edits own comment and stores history", async () => {
    const { missionId, commentId } = await createMissionAndComment();

    const edit = await request(app)
      .patch(`/api/v1/missions/${missionId}/comments/${commentId}`)
      .set("Authorization", authHeader())
      .send({ body: "Updated body" });

    expect(edit.status).toBe(200);
    expect(edit.body.body).toBe("Updated body");
    expect(edit.body.editCount).toBe(1);
    expect(edit.body.editedAt).toBeTruthy();

    const history = await request(app)
      .get(`/api/v1/missions/${missionId}/comments/${commentId}/history`)
      .set("Authorization", authHeader());
    expect(history.status).toBe(200);
    expect(history.body.data).toHaveLength(1);
    expect(history.body.data[0].previousBody).toBe("Initial body");
  });

  it("forbids editing another user's comment", async () => {
    const { missionId, commentId } = await createMissionAndComment();

    const res = await request(app)
      .patch(`/api/v1/missions/${missionId}/comments/${commentId}`)
      .set("Authorization", authHeader("00000000-0000-4000-a000-0000000000aa"))
      .send({ body: "Hacked" });

    expect(res.status).toBe(403);
  });

  it("soft-deletes own comment and hides body from list", async () => {
    const { missionId, commentId } = await createMissionAndComment();

    const del = await request(app)
      .delete(`/api/v1/missions/${missionId}/comments/${commentId}`)
      .set("Authorization", authHeader());
    expect(del.status).toBe(204);

    const list = await request(app)
      .get(`/api/v1/missions/${missionId}/comments`)
      .set("Authorization", authHeader());
    expect(list.body.data).toHaveLength(0);

    const withDeleted = await request(app)
      .get(`/api/v1/missions/${missionId}/comments?includeDeleted=true`)
      .set("Authorization", authHeader());
    expect(withDeleted.body.data).toHaveLength(1);
    expect(withDeleted.body.data[0].deletedAt).toBeTruthy();
    expect(withDeleted.body.data[0].body).toBe("");
  });

  it("toggles reactions idempotently", async () => {
    const { missionId, commentId } = await createMissionAndComment();

    const add1 = await request(app)
      .post(`/api/v1/missions/${missionId}/comments/${commentId}/reactions`)
      .set("Authorization", authHeader())
      .send({ emoji: "👍" });
    expect(add1.status).toBe(201);
    expect(add1.body.reactions["👍"].count).toBe(1);

    const add2 = await request(app)
      .post(`/api/v1/missions/${missionId}/comments/${commentId}/reactions`)
      .set("Authorization", authHeader())
      .send({ emoji: "👍" });
    expect(add2.body.reactions["👍"].count).toBe(1);

    const del = await request(app)
      .delete(`/api/v1/missions/${missionId}/comments/${commentId}/reactions`)
      .set("Authorization", authHeader())
      .send({ emoji: "👍" });
    expect(del.status).toBe(200);
    expect(del.body.reactions["👍"]).toBeUndefined();
  });

  it("lists comments with aggregated reactions and reacted flag", async () => {
    const { missionId, commentId } = await createMissionAndComment();

    await request(app)
      .post(`/api/v1/missions/${missionId}/comments/${commentId}/reactions`)
      .set("Authorization", authHeader())
      .send({ emoji: "🎉" });

    const list = await request(app)
      .get(`/api/v1/missions/${missionId}/comments`)
      .set("Authorization", authHeader());

    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    const c = list.body.data[0];
    expect(c.reactions["🎉"].count).toBe(1);
    expect(c.reactions["🎉"].reacted).toBe(true);
  });

  it("parses @mentions and creates mention + notification", async () => {
    // Ensure Agent A exists with a unique name our mention points to
    const m = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Mention test" });

    const c = await request(app)
      .post(`/api/v1/missions/${m.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Hello @agenta please review" });

    expect(c.status).toBe(201);

    const list = await request(app)
      .get(`/api/v1/missions/${m.body.id}/comments`)
      .set("Authorization", authHeader());
    const comment = list.body.data[0];
    expect(comment.mentions.length).toBeGreaterThanOrEqual(1);
    expect(comment.mentions[0].agentId).toBe("00000000-0000-4000-a000-000000000010");
  });

  it("returns mentionable candidates for an org", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/mentionables?q=agent`)
      .set("Authorization", authHeader());
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const agentHit = res.body.data.find((m: { kind: string; name: string }) => m.kind === "agent");
    expect(agentHit).toBeDefined();
  });

  it("validates parentId belongs to the same mission", async () => {
    const m1 = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Parent test 1" });
    const m2 = await request(app)
      .post(`/api/v1/organisations/${orgId}/missions`)
      .set("Authorization", authHeader())
      .send({ title: "Parent test 2" });
    const c1 = await request(app)
      .post(`/api/v1/missions/${m1.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Root" });

    const crossReply = await request(app)
      .post(`/api/v1/missions/${m2.body.id}/comments`)
      .set("Authorization", authHeader())
      .send({ body: "Nope", parentId: c1.body.id });
    expect(crossReply.status).toBe(400);
  });
});
