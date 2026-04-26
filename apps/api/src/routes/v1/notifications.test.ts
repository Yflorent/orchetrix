import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../../server.js";
import {
  applyMigrations,
  closeDatabase,
  getDatabase,
  getPgliteInstance,
  organisations,
  users,
} from "@orchestrix/db";
import type { Express } from "express";

const JWT_SECRET = "orchestrix-dev-secret-change-in-production";
const USER_ID = "00000000-0000-4000-a000-000000000001";

function authHeader(sub = USER_ID) {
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
  const pg = getPgliteInstance();
  if (!pg) throw new Error("Expected PGlite-backed db in tests");
  await applyMigrations(pg);

  app = createApp();

  const [org] = await db
    .insert(organisations)
    .values({
      name: "Test Org",
      slug: "test-org-notifications",
      templateType: "startup",
      settings: {},
    })
    .returning();
  orgId = org!.id;

  // FK recipient_user_id → users(id) requires the JWT sub to exist as a user.
  await db.insert(users).values({
    id: USER_ID,
    email: "notif-test@example.com",
    name: "Notif Test",
  });
}, 30_000);

afterAll(async () => {
  await closeDatabase();
});

describe("Notification Events", () => {
  it("POST /events emits an event and returns it", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({
        eventType: "mission_assigned",
        severity: "info",
        source: "test",
        payload: { missionId: "abc-123" },
        title: "Mission Assigned",
        body: "You have been assigned a new mission.",
        recipientUserIds: [USER_ID],
      });

    expect(res.status).toBe(201);
    expect(res.body.event).toBeDefined();
    expect(res.body.event.eventType).toBe("mission_assigned");
    expect(res.body.event.severity).toBe("info");
    expect(res.body.notifications).toBeDefined();
    expect(Array.isArray(res.body.notifications)).toBe(true);
  });

  it("GET /events lists events with pagination", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .query({ page: 1, limit: 10 });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.pagination).toBeDefined();
  });

  it("GET /events filters by eventType", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .query({ eventType: "mission_assigned" });

    expect(res.status).toBe(200);
    for (const evt of res.body.data) {
      expect(evt.eventType).toBe("mission_assigned");
    }
  });

  it("POST /events rejects invalid severity", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({ eventType: "test", severity: "extreme" });

    expect(res.status).toBe(400);
  });
});

describe("Routing Rules CRUD", () => {
  let ruleId: string;

  it("POST /rules creates a routing rule", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/rules`)
      .set("Authorization", authHeader())
      .send({
        eventType: "alert_budget_critical",
        name: "Budget alert to admins",
        description: "Route budget alerts to all admin users via email",
        channels: ["in_app", "email"],
        conditions: { severity: "critical" },
        recipients: { roles: ["admin"] },
        priority: "high",
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.name).toBe("Budget alert to admins");
    expect(res.body.eventType).toBe("alert_budget_critical");
    expect(res.body.channels).toEqual(["in_app", "email"]);
    expect(res.body.enabled).toBe(true);
    ruleId = res.body.id;
  });

  it("GET /rules lists rules", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/rules`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it("GET /rules filters by eventType", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/rules`)
      .set("Authorization", authHeader())
      .query({ eventType: "alert_budget_critical" });

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    for (const rule of res.body.data) {
      expect(rule.eventType).toBe("alert_budget_critical");
    }
  });

  it("GET /rules/:ruleId returns a single rule", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/rules/${ruleId}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(ruleId);
    expect(res.body.name).toBe("Budget alert to admins");
  });

  it("PATCH /rules/:ruleId updates a rule", async () => {
    const res = await request(app)
      .patch(`/api/v1/organisations/${orgId}/notifications/rules/${ruleId}`)
      .set("Authorization", authHeader())
      .send({ name: "Updated rule name", enabled: false });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Updated rule name");
    expect(res.body.enabled).toBe(false);
  });

  it("DELETE /rules/:ruleId deletes a rule", async () => {
    const res = await request(app)
      .delete(`/api/v1/organisations/${orgId}/notifications/rules/${ruleId}`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/rules/${ruleId}`)
      .set("Authorization", authHeader());

    expect(getRes.status).toBe(404);
  });

  it("GET /rules/:ruleId returns 404 for nonexistent rule", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/rules/00000000-0000-4000-a000-000000000099`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(404);
  });
});

describe("User Preferences", () => {
  it("PUT /preferences upserts a preference", async () => {
    const res = await request(app)
      .put(`/api/v1/organisations/${orgId}/notifications/preferences`)
      .set("Authorization", authHeader())
      .send({
        channel: "email",
        eventType: "mission_assigned",
        enabled: false,
      });

    expect(res.status).toBe(200);
    expect(res.body.channel).toBe("email");
    expect(res.body.eventType).toBe("mission_assigned");
    expect(res.body.enabled).toBe(false);
  });

  it("PUT /preferences updates existing preference", async () => {
    const res = await request(app)
      .put(`/api/v1/organisations/${orgId}/notifications/preferences`)
      .set("Authorization", authHeader())
      .send({
        channel: "email",
        eventType: "mission_assigned",
        enabled: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(true);
  });

  it("GET /preferences lists user preferences", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/preferences`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Delivered Notifications", () => {
  let notificationId: string;

  beforeAll(async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({
        eventType: "mention",
        title: "You were mentioned",
        body: "Someone mentioned you in a comment.",
        recipientUserIds: [USER_ID],
      });
    if (res.body.notifications?.length > 0) {
      notificationId = res.body.notifications[0].id;
    }
  });

  it("GET /notifications lists notifications", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.pagination).toBeDefined();
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(1);
  });

  it("GET /notifications filters unread only", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications`)
      .set("Authorization", authHeader())
      .query({ unreadOnly: "true" });

    expect(res.status).toBe(200);
    for (const n of res.body.data) {
      expect(n.readAt).toBeNull();
    }
  });

  it("GET /unread-count returns count", async () => {
    const res = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/unread-count`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(typeof res.body.count).toBe("number");
    expect(res.body.count).toBeGreaterThanOrEqual(1);
  });

  it("POST /:notificationId/read marks as read", async () => {
    if (!notificationId) return;

    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/${notificationId}/read`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(res.body.readAt).toBeDefined();
    expect(res.body.readAt).not.toBeNull();
  });

  it("POST /read-all marks all as read", async () => {
    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/read-all`)
      .set("Authorization", authHeader());

    expect(res.status).toBe(200);
    expect(typeof res.body.updated).toBe("number");

    const countRes = await request(app)
      .get(`/api/v1/organisations/${orgId}/notifications/unread-count`)
      .set("Authorization", authHeader());

    expect(countRes.body.count).toBe(0);
  });
});

describe("Event emission with routing rules", () => {
  it("routes events through matching rules with channel preferences", async () => {
    await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/rules`)
      .set("Authorization", authHeader())
      .send({
        eventType: "approval_requested",
        name: "Approval via in_app",
        channels: ["in_app"],
        recipients: { userIds: [USER_ID] },
      });

    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({
        eventType: "approval_requested",
        title: "Approval needed",
        payload: { approvalId: "xyz" },
      });

    expect(res.status).toBe(201);
    expect(res.body.notifications.length).toBeGreaterThanOrEqual(1);
    const notif = res.body.notifications[0];
    expect(notif.type).toBe("approval_requested");
    expect(notif.recipientUserId).toBe(USER_ID);
    expect(notif.channelsSent).toContain("in_app");
  });

  it("skips channels disabled by user preference", async () => {
    await request(app)
      .put(`/api/v1/organisations/${orgId}/notifications/preferences`)
      .set("Authorization", authHeader())
      .send({
        channel: "in_app",
        eventType: "system",
        enabled: false,
      });

    await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/rules`)
      .set("Authorization", authHeader())
      .send({
        eventType: "system",
        name: "System notifications",
        channels: ["in_app"],
        recipients: { userIds: [USER_ID] },
      });

    const res = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({
        eventType: "system",
        title: "System update",
      });

    expect(res.status).toBe(201);
    const userNotifs = res.body.notifications.filter(
      (n: { recipientUserId: string }) => n.recipientUserId === USER_ID,
    );
    expect(userNotifs.length).toBe(0);
  });

  it("uses condition matching on event payload", async () => {
    await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/rules`)
      .set("Authorization", authHeader())
      .send({
        eventType: "alert_underperformance",
        name: "Critical underperformance only",
        channels: ["in_app"],
        conditions: { level: "critical" },
        recipients: { userIds: [USER_ID] },
      });

    const criticalRes = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({
        eventType: "alert_underperformance",
        title: "Agent underperforming",
        payload: { level: "critical", agentName: "Agent X" },
      });

    expect(criticalRes.status).toBe(201);
    expect(criticalRes.body.notifications.length).toBeGreaterThanOrEqual(1);

    const warningRes = await request(app)
      .post(`/api/v1/organisations/${orgId}/notifications/events`)
      .set("Authorization", authHeader())
      .send({
        eventType: "alert_underperformance",
        title: "Agent underperforming",
        payload: { level: "warning", agentName: "Agent Y" },
      });

    expect(warningRes.status).toBe(201);
    expect(warningRes.body.notifications.length).toBe(0);
  });
});
