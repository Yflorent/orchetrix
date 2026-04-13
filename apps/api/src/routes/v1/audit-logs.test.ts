import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../server.js";
import { getDatabase, closeDatabase, organisations, auditLogs } from "@orchestrix/db";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Express } from "express";

const JWT_SECRET = "orchestrix-dev-secret-change-in-production";
const __dirname = dirname(fileURLToPath(import.meta.url));

const userId = "00000000-0000-4000-a000-000000000001";
const entityId = "00000000-0000-4000-a000-000000000099";

function authHeader(sub = userId, organisationId?: string) {
  const payload: Record<string, string> = { sub };
  if (organisationId) payload.organisationId = organisationId;
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });
  return `Bearer ${token}`;
}

let app: Express;
let orgId: string;

beforeAll(async () => {
  const tmpDir = mkdtempSync(`${tmpdir()}/orchestrix-test-audit-`);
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
      name: "Audit Test Org",
      slug: "audit-test-org",
      templateType: "startup",
      settings: {},
    })
    .returning();
  orgId = org!.id;

  const now = Date.now();
  await db.insert(auditLogs).values([
    {
      organisationId: orgId,
      actorType: "user",
      actorUserId: userId,
      action: "mission.create",
      entityType: "mission",
      entityId,
      metadata: { title: "Test mission" },
      createdAt: new Date(now - 3000),
    },
    {
      organisationId: orgId,
      actorType: "agent",
      actorAgentId: "00000000-0000-4000-a000-000000000050",
      action: "mission.update",
      entityType: "mission",
      entityId,
      changes: { status: "in_progress" },
      metadata: { method: "PATCH" },
      createdAt: new Date(now - 2000),
    },
    {
      organisationId: orgId,
      actorType: "system",
      action: "pulse.create",
      entityType: "pulse",
      entityId: "00000000-0000-4000-a000-000000000088",
      metadata: {},
      createdAt: new Date(now - 1000),
    },
  ]);
}, 30_000);

afterAll(async () => {
  await closeDatabase();
});

describe("GET /api/v1/organisations/:orgId/audit-logs", () => {
  it("returns all audit logs for the organisation", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs`)
      .set("Authorization", authHeader(userId, orgId));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.hasMore).toBe(false);
    expect(res.body.nextCursor).toBeNull();
  });

  it("filters by actorType", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?actorType=agent`)
      .set("Authorization", authHeader(userId, orgId));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].actorType).toBe("agent");
  });

  it("filters by entityType", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?entityType=pulse`)
      .set("Authorization", authHeader(userId, orgId));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].entityType).toBe("pulse");
  });

  it("filters by action", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?action=mission.create`)
      .set("Authorization", authHeader(userId, orgId));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].action).toBe("mission.create");
  });

  it("filters by entityId", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?entityId=${entityId}`)
      .set("Authorization", authHeader(userId, orgId));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });

  it("respects limit parameter", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?limit=1`)
      .set("Authorization", authHeader(userId, orgId));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.hasMore).toBe(true);
    expect(res.body.nextCursor).toBeDefined();
  });

  it("supports cursor-based pagination", async () => {
    const first = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?limit=1`)
      .set("Authorization", authHeader(userId, orgId));

    expect(first.body.nextCursor).toBeDefined();

    const second = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs?limit=1&cursor=${first.body.nextCursor}`)
      .set("Authorization", authHeader(userId, orgId));

    expect(second.status).toBe(200);
    expect(second.body.data).toHaveLength(1);
    expect(second.body.data[0].id).not.toBe(first.body.data[0].id);
  });

  it("requires authentication", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/audit-logs`);

    expect(res.status).toBe(401);
  });
});
