import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb } from "../test-utils/pglite.js";

process.env.JWT_SECRET = "test-secret-key-that-is-at-least-32-chars";
process.env.NODE_ENV = "test";

let pglite: PGlite;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: any;


vi.mock("../realtime/socket-server.js", () => ({
  emitToUser: vi.fn(),
  emitToOrganisation: vi.fn(),
  emitReadToUser: vi.fn(),
  emitAllReadToUser: vi.fn(),
  emitUnreadCountToUser: vi.fn(),
}));
vi.mock("../email/service.js", () => ({
  queueNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./integrations.js", () => ({
  dispatchToProvider: vi.fn().mockResolvedValue(undefined),
}));

beforeAll(async () => {
  const testDb = await createTestDb();
  pglite = testDb.pg;
  db = testDb.db;

  vi.mock("@orchestrix/db", async (importOriginal) => {
    const original = await importOriginal<typeof import("@orchestrix/db")>();
    return {
      ...original,
      getDatabase: () => db,
    };
  });
});

afterAll(async () => {
  await pglite.close();
});

beforeEach(async () => {
  await pglite.exec(`
    DELETE FROM "approval_decisions";
    DELETE FROM "approval_steps";
    DELETE FROM "approvals";
    DELETE FROM "approval_delegations";
    DELETE FROM "approval_policies";
    DELETE FROM "audit_logs";
    DELETE FROM "notifications";
    DELETE FROM "notification_events";
    DELETE FROM "organisation_members";
    DELETE FROM "users";
    DELETE FROM "organisations";
  `);
});

async function seedOrgAndUsers() {
  const [org] = await pglite.query<{ id: string }>(
    `INSERT INTO organisations (name, slug) VALUES ('Acme', 'acme-${Date.now()}') RETURNING id`,
  ).then((r) => r.rows);
  const ids: string[] = [];
  for (const email of ["u1@a.com", "u2@a.com", "u3@a.com", "manager@a.com"]) {
    const row = await pglite.query<{ id: string }>(
      `INSERT INTO users (email, name) VALUES ($1, 'x') RETURNING id`,
      [email],
    );
    ids.push(row.rows[0]!.id);
  }
  for (let i = 0; i < ids.length; i++) {
    await pglite.query(
      `INSERT INTO organisation_members (organisation_id, user_id, role) VALUES ($1, $2, $3)`,
      [org!.id, ids[i], i === 3 ? "manager" : "member"],
    );
  }
  return {
    orgId: org!.id,
    userIds: { u1: ids[0]!, u2: ids[1]!, u3: ids[2]!, manager: ids[3]! },
  };
}

describe("approvals service", () => {
  async function load() {
    return await import("./approvals.js");
  }

  it("creates a policy and a pending request that notifies eligible approvers", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();

    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "mission.delete",
      name: "Delete mission",
      steps: [
        { name: "Manager OK", strategy: "any", approverRules: [{ type: "role", value: "manager" }] },
      ],
    });
    expect(policy.id).toBeDefined();

    const result = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "mission",
      subjectId: "mission-1",
      requesterUserId: userIds.u1,
    });
    expect(result.request.status).toBe("pending");
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0]!.eligibleApproverUserIds).toEqual([userIds.manager]);
    expect(result.steps[0]!.requiredCount).toBe(1);
  });

  it("approves with strategy=any after first approve", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t1",
      name: "P1",
      steps: [{ strategy: "any", approverRules: [{ type: "role", value: "manager" }] }],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });

    const res = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "approve",
      actorUserId: userIds.manager,
    });
    expect(res.request.status).toBe("approved");
    expect(res.steps[0]!.status).toBe("approved");
  });

  it("rejects the whole request if any step rejects", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t2",
      name: "P2",
      steps: [
        { strategy: "any", approverRules: [{ type: "role", value: "manager" }] },
        { strategy: "any", approverRules: [{ type: "role", value: "member" }] },
      ],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });
    const res = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "reject",
      reason: "nope",
      actorUserId: userIds.manager,
    });
    expect(res.request.status).toBe("rejected");
  });

  it("advances to next step and notifies next approvers", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t3",
      name: "P3",
      steps: [
        { name: "step1", strategy: "any", approverRules: [{ type: "user", value: userIds.u2 }] },
        { name: "step2", strategy: "any", approverRules: [{ type: "user", value: userIds.u3 }] },
      ],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });

    const afterStep1 = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "approve",
      actorUserId: userIds.u2,
    });
    expect(afterStep1.request.status).toBe("pending");
    expect(afterStep1.request.currentStep).toBe(2);
    expect(afterStep1.steps[1]!.startedAt).not.toBeNull();

    const final = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[1]!.id,
      decision: "approve",
      actorUserId: userIds.u3,
    });
    expect(final.request.status).toBe("approved");
  });

  it("quorum strategy requires N approvals", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t4",
      name: "P4",
      steps: [
        {
          strategy: "quorum",
          quorumCount: 2,
          approverRules: [
            { type: "user", value: userIds.u1 },
            { type: "user", value: userIds.u2 },
            { type: "user", value: userIds.u3 },
          ],
        },
      ],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.manager,
    });
    expect(steps[0]!.requiredCount).toBe(2);

    const afterFirst = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "approve",
      actorUserId: userIds.u1,
    });
    expect(afterFirst.request.status).toBe("pending");

    const afterSecond = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "approve",
      actorUserId: userIds.u2,
    });
    expect(afterSecond.request.status).toBe("approved");
  });

  it("rejects double voting by same approver", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t5",
      name: "P5",
      steps: [
        {
          strategy: "quorum",
          quorumCount: 2,
          approverRules: [
            { type: "user", value: userIds.u1 },
            { type: "user", value: userIds.u2 },
          ],
        },
      ],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.manager,
    });
    await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "approve",
      actorUserId: userIds.u1,
    });
    await expect(
      svc.decide({
        organisationId: orgId,
        requestId: request.id,
        stepId: steps[0]!.id,
        decision: "approve",
        actorUserId: userIds.u1,
      }),
    ).rejects.toMatchObject({ code: "APPROVAL_NOT_PENDING" });
  });

  it("delegation lets target user approve on behalf of delegator", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();

    await svc.createDelegation({
      organisationId: orgId,
      fromUserId: userIds.manager,
      toUserId: userIds.u2,
      endAt: new Date(Date.now() + 24 * 3600_000),
    });

    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t6",
      name: "P6",
      steps: [{ strategy: "any", approverRules: [{ type: "role", value: "manager" }] }],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });
    expect(steps[0]!.eligibleApproverUserIds).toContain(userIds.u2);

    const res = await svc.decide({
      organisationId: orgId,
      requestId: request.id,
      stepId: steps[0]!.id,
      decision: "approve",
      actorUserId: userIds.u2,
    });
    expect(res.request.status).toBe("approved");
    expect(res.decisions[0]!.delegatedFromUserId).toBe(userIds.manager);
  });

  it("processEscalations auto-approves on timeout when configured", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t7",
      name: "P7",
      steps: [
        {
          strategy: "any",
          approverRules: [{ type: "role", value: "manager" }],
          slaMinutes: 1,
          onTimeoutAction: "approve",
        },
      ],
    });
    const { request } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });

    const future = new Date(Date.now() + 10 * 60_000);
    const result = await svc.processEscalations(future);
    expect(result.autoApproved.length).toBe(1);

    const fresh = await svc.getRequest(orgId, request.id);
    expect(fresh.request.status).toBe("approved");
  });

  it("processEscalations escalates to target user on timeout", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t8",
      name: "P8",
      steps: [
        {
          strategy: "any",
          approverRules: [{ type: "user", value: userIds.u2 }],
          slaMinutes: 1,
          onTimeoutAction: "escalate",
          escalationToUserId: userIds.manager,
        },
      ],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });

    const future = new Date(Date.now() + 10 * 60_000);
    const result = await svc.processEscalations(future);
    expect(result.escalated).toContain(steps[0]!.id);

    const fresh = await svc.getRequest(orgId, request.id);
    expect(fresh.steps[0]!.eligibleApproverUserIds).toContain(userIds.manager);
  });

  it("cancels a pending request (requester only)", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t9",
      name: "P9",
      steps: [{ strategy: "any", approverRules: [{ type: "role", value: "manager" }] }],
    });
    const { request } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });
    const res = await svc.cancelRequest({
      organisationId: orgId,
      requestId: request.id,
      actorUserId: userIds.u1,
      reason: "no longer needed",
    });
    expect(res.request.status).toBe("cancelled");

    await expect(
      svc.cancelRequest({
        organisationId: orgId,
        requestId: request.id,
        actorUserId: userIds.u2,
      }),
    ).rejects.toMatchObject({ code: "APPROVAL_NOT_PENDING" });
  });

  it("rejects decisions from non-eligible users", async () => {
    const svc = await load();
    const { orgId, userIds } = await seedOrgAndUsers();
    const policy = await svc.createPolicy({
      organisationId: orgId,
      type: "t10",
      name: "P10",
      steps: [{ strategy: "any", approverRules: [{ type: "user", value: userIds.u2 }] }],
    });
    const { request, steps } = await svc.createRequest({
      organisationId: orgId,
      policyId: policy.id,
      subjectType: "x",
      subjectId: "1",
      requesterUserId: userIds.u1,
    });
    await expect(
      svc.decide({
        organisationId: orgId,
        requestId: request.id,
        stepId: steps[0]!.id,
        decision: "approve",
        actorUserId: userIds.u3,
      }),
    ).rejects.toMatchObject({ code: "APPROVAL_FORBIDDEN" });
  });
});
