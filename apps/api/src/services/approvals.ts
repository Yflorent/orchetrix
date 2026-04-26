import { and, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import {
  getDatabase,
  approvals,
  approvalSteps,
  approvalDecisions,
  approvalDelegations,
  approvalPolicies,
  organisationMembers,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";
import { appendAuditLog } from "./audit.js";
import { emitEvent } from "./notifications.js";
import { logger } from "../utils/logger.js";

export type StepStrategy = "any" | "all" | "quorum";
export type TimeoutAction = "approve" | "reject" | "escalate";
export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled" | "escalated";
export type StepStatus = "pending" | "approved" | "rejected" | "skipped" | "escalated";
export type Decision = "approve" | "reject" | "abstain";

export interface ApproverRule {
  type: "role" | "user" | "agent";
  value: string;
}

export interface PolicyStepConfig {
  name?: string;
  strategy?: StepStrategy;
  quorumCount?: number;
  approverRules?: ApproverRule[];
  slaMinutes?: number;
  onTimeoutAction?: TimeoutAction;
  escalationToUserId?: string;
  escalationToRole?: string;
}

export interface CreatePolicyInput {
  organisationId: string;
  type: string;
  name: string;
  description?: string;
  steps: PolicyStepConfig[];
  slaHours?: number;
  enabled?: boolean;
}

function validateSteps(steps: PolicyStepConfig[]): void {
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new ApiError(400, "APPROVAL_POLICY_INVALID", "Policy must have at least one step");
  }
  steps.forEach((step, idx) => {
    const strategy = step.strategy ?? "any";
    if (!["any", "all", "quorum"].includes(strategy)) {
      throw new ApiError(400, "APPROVAL_POLICY_INVALID", `Step ${idx}: invalid strategy`);
    }
    if (strategy === "quorum" && (!step.quorumCount || step.quorumCount < 1)) {
      throw new ApiError(400, "APPROVAL_POLICY_INVALID", `Step ${idx}: quorum strategy requires quorumCount >= 1`);
    }
    if (!step.approverRules || step.approverRules.length === 0) {
      throw new ApiError(400, "APPROVAL_POLICY_INVALID", `Step ${idx}: approverRules required`);
    }
    for (const rule of step.approverRules) {
      if (!["role", "user", "agent"].includes(rule.type)) {
        throw new ApiError(400, "APPROVAL_POLICY_INVALID", `Step ${idx}: invalid approver rule type`);
      }
    }
  });
}

export async function createPolicy(input: CreatePolicyInput) {
  validateSteps(input.steps);
  const db = getDatabase();
  const [row] = await db
    .insert(approvalPolicies)
    .values({
      organisationId: input.organisationId,
      type: input.type,
      name: input.name,
      description: input.description ?? null,
      steps: input.steps,
      slaHours: input.slaHours ?? null,
      enabled: input.enabled ?? true,
    })
    .returning();
  return row!;
}

export async function listPolicies(orgId: string, type?: string) {
  const db = getDatabase();
  const conditions = [eq(approvalPolicies.organisationId, orgId)];
  if (type) conditions.push(eq(approvalPolicies.type, type));
  return await db
    .select()
    .from(approvalPolicies)
    .where(and(...conditions))
    .orderBy(desc(approvalPolicies.createdAt));
}

export async function updatePolicy(
  policyId: string,
  orgId: string,
  patch: Partial<Pick<CreatePolicyInput, "name" | "description" | "steps" | "slaHours" | "enabled">>,
) {
  const db = getDatabase();
  if (patch.steps) validateSteps(patch.steps);
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (patch.name !== undefined) updates["name"] = patch.name;
  if (patch.description !== undefined) updates["description"] = patch.description;
  if (patch.steps !== undefined) updates["steps"] = patch.steps;
  if (patch.slaHours !== undefined) updates["slaHours"] = patch.slaHours;
  if (patch.enabled !== undefined) updates["enabled"] = patch.enabled;

  const [row] = await db
    .update(approvalPolicies)
    .set(updates)
    .where(and(eq(approvalPolicies.id, policyId), eq(approvalPolicies.organisationId, orgId)))
    .returning();
  if (!row) throw new ApiError(404, "APPROVAL_POLICY_NOT_FOUND", "Policy not found");
  return row;
}

async function resolveApprovers(
  orgId: string,
  rules: ApproverRule[],
  now: Date,
): Promise<string[]> {
  const db = getDatabase();
  const userIds = new Set<string>();

  for (const rule of rules) {
    if (rule.type === "user") {
      userIds.add(rule.value);
    } else if (rule.type === "role") {
      const rows = await db
        .select({ userId: organisationMembers.userId })
        .from(organisationMembers)
        .where(
          and(
            eq(organisationMembers.organisationId, orgId),
            eq(organisationMembers.role, rule.value),
          ),
        );
      rows.forEach((r) => userIds.add(r.userId));
    }
  }

  const delegated = new Set<string>();
  for (const userId of userIds) {
    const active = await db
      .select({ toUserId: approvalDelegations.toUserId })
      .from(approvalDelegations)
      .where(
        and(
          eq(approvalDelegations.organisationId, orgId),
          eq(approvalDelegations.fromUserId, userId),
          isNull(approvalDelegations.revokedAt),
          lte(approvalDelegations.startAt, now),
          gte(approvalDelegations.endAt, now),
        ),
      );
    active.forEach((d) => delegated.add(d.toUserId));
  }
  delegated.forEach((id) => userIds.add(id));

  return [...userIds];
}

export interface CreateRequestInput {
  organisationId: string;
  policyId: string;
  subjectType: string;
  subjectId: string;
  title?: string;
  data?: Record<string, unknown>;
  reason?: string;
  requesterUserId?: string | null;
  requesterAgentId?: string | null;
  ipAddress?: string | null;
}

function computeRequiredCount(strategy: StepStrategy, quorumCount: number | undefined, eligibleCount: number): number {
  if (strategy === "all") return Math.max(1, eligibleCount);
  if (strategy === "quorum") return Math.max(1, quorumCount ?? 1);
  return 1;
}

export async function createRequest(input: CreateRequestInput) {
  const db = getDatabase();
  const now = new Date();

  const [policy] = await db
    .select()
    .from(approvalPolicies)
    .where(
      and(
        eq(approvalPolicies.id, input.policyId),
        eq(approvalPolicies.organisationId, input.organisationId),
      ),
    )
    .limit(1);
  if (!policy) throw new ApiError(404, "APPROVAL_POLICY_NOT_FOUND", "Policy not found");
  if (!policy.enabled) throw new ApiError(400, "APPROVAL_POLICY_INVALID", "Policy is disabled");

  const steps = (policy.steps as PolicyStepConfig[]) ?? [];
  if (steps.length === 0) {
    throw new ApiError(400, "APPROVAL_POLICY_INVALID", "Policy has no steps");
  }

  const [request] = await db
    .insert(approvals)
    .values({
      organisationId: input.organisationId,
      policyId: policy.id,
      type: policy.type,
      status: "pending",
      currentStep: 1,
      totalSteps: steps.length,
      requesterUserId: input.requesterUserId ?? null,
      requesterAgentId: input.requesterAgentId ?? null,
      data: {
        ...(input.data ?? {}),
        title: input.title ?? `${policy.type} request`,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        reason: input.reason ?? null,
      },
    })
    .returning();
  if (!request) throw new ApiError(500, "INTERNAL_ERROR", "Failed to create request");

  const stepRows = [];
  for (let i = 0; i < steps.length; i++) {
    const cfg = steps[i]!;
    const strategy = (cfg.strategy ?? "any") as StepStrategy;
    const eligible = await resolveApprovers(input.organisationId, cfg.approverRules ?? [], now);
    const required = computeRequiredCount(strategy, cfg.quorumCount, eligible.length);
    const isFirst = i === 0;
    const deadline = cfg.slaMinutes ? new Date(now.getTime() + cfg.slaMinutes * 60_000) : null;

    const [row] = await db
      .insert(approvalSteps)
      .values({
        approvalId: request.id,
        stepOrder: i + 1,
        name: cfg.name ?? `Step ${i + 1}`,
        strategy,
        requiredCount: required,
        approvalsReceived: 0,
        rejectionsReceived: 0,
        eligibleApproverUserIds: eligible,
        status: isFirst ? "pending" : "pending",
        startedAt: isFirst ? now : null,
        deadlineAt: isFirst ? deadline : null,
        onTimeoutAction: (cfg.onTimeoutAction ?? "escalate") as TimeoutAction,
        escalationToUserId: cfg.escalationToUserId ?? null,
        escalationToRole: cfg.escalationToRole ?? null,
      })
      .returning();
    stepRows.push(row!);
  }

  await appendAuditLog({
    organisationId: input.organisationId,
    actorType: input.requesterUserId ? "user" : input.requesterAgentId ? "agent" : "system",
    actorUserId: input.requesterUserId ?? null,
    actorAgentId: input.requesterAgentId ?? null,
    action: "approval.request.created",
    entityType: "approval_request",
    entityId: request.id,
    metadata: { policyId: policy.id, subjectType: input.subjectType, subjectId: input.subjectId },
    ipAddress: input.ipAddress ?? null,
  });

  const firstStep = stepRows[0]!;
  await emitEvent({
    organisationId: input.organisationId,
    eventType: "approval.requested",
    severity: "info",
    source: "approvals",
    title: `Approbation requise: ${request.type}`,
    body: input.reason ?? undefined,
    payload: {
      approvalId: request.id,
      policyId: policy.id,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      stepId: firstStep.id,
    },
    recipientUserIds: firstStep.eligibleApproverUserIds as string[],
  });

  return { request, steps: stepRows };
}

export async function getRequest(orgId: string, requestId: string) {
  const db = getDatabase();
  const [request] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.id, requestId), eq(approvals.organisationId, orgId)))
    .limit(1);
  if (!request) throw new ApiError(404, "APPROVAL_REQUEST_NOT_FOUND", "Request not found");

  const steps = await db
    .select()
    .from(approvalSteps)
    .where(eq(approvalSteps.approvalId, requestId))
    .orderBy(approvalSteps.stepOrder);

  const decisions = await db
    .select()
    .from(approvalDecisions)
    .where(eq(approvalDecisions.approvalId, requestId))
    .orderBy(approvalDecisions.createdAt);

  return { request, steps, decisions };
}

export interface ListRequestsFilters {
  organisationId: string;
  status?: RequestStatus;
  type?: string;
  subjectType?: string;
  subjectId?: string;
  requesterUserId?: string;
  pendingForUserId?: string;
  limit?: number;
}

export async function listRequests(filters: ListRequestsFilters) {
  const db = getDatabase();
  const conditions = [eq(approvals.organisationId, filters.organisationId)];
  if (filters.status) conditions.push(eq(approvals.status, filters.status));
  if (filters.type) conditions.push(eq(approvals.type, filters.type));
  if (filters.requesterUserId) conditions.push(eq(approvals.requesterUserId, filters.requesterUserId));

  const rows = await db
    .select()
    .from(approvals)
    .where(and(...conditions))
    .orderBy(desc(approvals.createdAt))
    .limit(Math.min(filters.limit ?? 100, 500));

  if (!filters.pendingForUserId) return rows;

  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return [];
  const activeSteps = await db
    .select({ approvalId: approvalSteps.approvalId, eligible: approvalSteps.eligibleApproverUserIds })
    .from(approvalSteps)
    .where(and(inArray(approvalSteps.approvalId, ids), eq(approvalSteps.status, "pending")));
  const pendingFor = new Set(
    activeSteps
      .filter((s) => (s.eligible as string[]).includes(filters.pendingForUserId!))
      .map((s) => s.approvalId),
  );
  return rows.filter((r) => pendingFor.has(r.id));
}

export interface DecideInput {
  organisationId: string;
  requestId: string;
  stepId: string;
  decision: Decision;
  actorUserId?: string | null;
  actorAgentId?: string | null;
  reason?: string;
  ipAddress?: string | null;
}

export async function decide(input: DecideInput) {
  const db = getDatabase();
  const now = new Date();

  const [request] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.id, input.requestId), eq(approvals.organisationId, input.organisationId)))
    .limit(1);
  if (!request) throw new ApiError(404, "APPROVAL_REQUEST_NOT_FOUND", "Request not found");
  if (request.status !== "pending") {
    throw new ApiError(409, "APPROVAL_NOT_PENDING", `Request is ${request.status}`);
  }

  const [step] = await db
    .select()
    .from(approvalSteps)
    .where(and(eq(approvalSteps.id, input.stepId), eq(approvalSteps.approvalId, input.requestId)))
    .limit(1);
  if (!step) throw new ApiError(404, "APPROVAL_STEP_NOT_FOUND", "Step not found");
  if (step.status !== "pending") {
    throw new ApiError(409, "APPROVAL_NOT_PENDING", `Step is ${step.status}`);
  }

  let delegatedFromUserId: string | null = null;
  if (input.actorUserId) {
    const eligible = (step.eligibleApproverUserIds as string[]) ?? [];
    if (!eligible.includes(input.actorUserId)) {
      throw new ApiError(403, "APPROVAL_FORBIDDEN", "Not eligible to approve this step");
    }
    const [delegation] = await db
      .select({ fromUserId: approvalDelegations.fromUserId })
      .from(approvalDelegations)
      .where(
        and(
          eq(approvalDelegations.organisationId, input.organisationId),
          eq(approvalDelegations.toUserId, input.actorUserId),
          isNull(approvalDelegations.revokedAt),
          lte(approvalDelegations.startAt, now),
          gte(approvalDelegations.endAt, now),
        ),
      )
      .limit(1);
    delegatedFromUserId = delegation?.fromUserId ?? null;
  } else if (!input.actorAgentId) {
    throw new ApiError(400, "VALIDATION_ERROR", "Actor required");
  }

  const [alreadyDecided] = await db
    .select({ id: approvalDecisions.id })
    .from(approvalDecisions)
    .where(
      and(
        eq(approvalDecisions.stepId, step.id),
        input.actorUserId
          ? eq(approvalDecisions.approverUserId, input.actorUserId)
          : eq(approvalDecisions.approverAgentId, input.actorAgentId!),
      ),
    )
    .limit(1);
  if (alreadyDecided) {
    throw new ApiError(409, "APPROVAL_NOT_PENDING", "Already voted on this step");
  }

  await db.insert(approvalDecisions).values({
    approvalId: request.id,
    stepId: step.id,
    approverUserId: input.actorUserId ?? null,
    approverAgentId: input.actorAgentId ?? null,
    decision: input.decision,
    reason: input.reason ?? null,
    delegatedFromUserId,
  });

  const nextApprovals = step.approvalsReceived + (input.decision === "approve" ? 1 : 0);
  const nextRejections = step.rejectionsReceived + (input.decision === "reject" ? 1 : 0);

  let stepStatus: StepStatus = "pending";
  if (input.decision === "reject") {
    stepStatus = "rejected";
  } else if (nextApprovals >= step.requiredCount) {
    stepStatus = "approved";
  }

  await db
    .update(approvalSteps)
    .set({
      approvalsReceived: nextApprovals,
      rejectionsReceived: nextRejections,
      status: stepStatus,
      decision: stepStatus === "approved" ? "approve" : stepStatus === "rejected" ? "reject" : null,
      decisionReason: stepStatus !== "pending" ? input.reason ?? null : null,
      decidedByUserId: stepStatus !== "pending" ? input.actorUserId ?? null : null,
      decidedByAgentId: stepStatus !== "pending" ? input.actorAgentId ?? null : null,
      decidedAt: stepStatus !== "pending" ? now : null,
    })
    .where(eq(approvalSteps.id, step.id));

  await appendAuditLog({
    organisationId: input.organisationId,
    actorType: input.actorUserId ? "user" : "agent",
    actorUserId: input.actorUserId ?? null,
    actorAgentId: input.actorAgentId ?? null,
    action: `approval.decision.${input.decision}`,
    entityType: "approval_step",
    entityId: step.id,
    metadata: {
      approvalId: request.id,
      stepOrder: step.stepOrder,
      delegatedFromUserId,
      reason: input.reason ?? null,
    },
    ipAddress: input.ipAddress ?? null,
  });

  if (stepStatus === "rejected") {
    return finalizeRequest(request.id, input.organisationId, "rejected", input.reason ?? null, now);
  }
  if (stepStatus === "approved") {
    return advanceOrComplete(request.id, input.organisationId, step.stepOrder, now);
  }

  return getRequest(input.organisationId, request.id);
}

async function advanceOrComplete(
  requestId: string,
  orgId: string,
  completedStepOrder: number,
  now: Date,
) {
  const db = getDatabase();
  const [next] = await db
    .select()
    .from(approvalSteps)
    .where(and(eq(approvalSteps.approvalId, requestId), eq(approvalSteps.stepOrder, completedStepOrder + 1)))
    .limit(1);

  if (!next) {
    return finalizeRequest(requestId, orgId, "approved", null, now);
  }

  const policyId = (await db
    .select({ policyId: approvals.policyId })
    .from(approvals)
    .where(eq(approvals.id, requestId))
    .limit(1))[0]?.policyId;

  let deadline: Date | null = null;
  if (policyId) {
    const [policy] = await db
      .select({ steps: approvalPolicies.steps })
      .from(approvalPolicies)
      .where(eq(approvalPolicies.id, policyId))
      .limit(1);
    const cfg = (policy?.steps as PolicyStepConfig[] | undefined)?.[completedStepOrder];
    if (cfg?.slaMinutes) deadline = new Date(now.getTime() + cfg.slaMinutes * 60_000);
  }

  await db
    .update(approvalSteps)
    .set({ startedAt: now, deadlineAt: deadline })
    .where(eq(approvalSteps.id, next.id));

  await db
    .update(approvals)
    .set({ currentStep: next.stepOrder })
    .where(eq(approvals.id, requestId));

  await emitEvent({
    organisationId: orgId,
    eventType: "approval.step.advanced",
    severity: "info",
    source: "approvals",
    title: `Étape suivante d'approbation: ${next.name ?? next.stepOrder}`,
    payload: { approvalId: requestId, stepId: next.id, stepOrder: next.stepOrder },
    recipientUserIds: next.eligibleApproverUserIds as string[],
  });

  return getRequest(orgId, requestId);
}

async function finalizeRequest(
  requestId: string,
  orgId: string,
  finalStatus: "approved" | "rejected",
  reason: string | null,
  now: Date,
) {
  const db = getDatabase();
  const [row] = await db
    .update(approvals)
    .set({ status: finalStatus, decidedAt: now, decisionReason: reason })
    .where(eq(approvals.id, requestId))
    .returning();

  const pendingSteps = await db
    .select({ id: approvalSteps.id })
    .from(approvalSteps)
    .where(and(eq(approvalSteps.approvalId, requestId), eq(approvalSteps.status, "pending")));
  if (pendingSteps.length > 0) {
    await db
      .update(approvalSteps)
      .set({ status: "skipped" })
      .where(inArray(approvalSteps.id, pendingSteps.map((s) => s.id)));
  }

  await appendAuditLog({
    organisationId: orgId,
    actorType: "system",
    action: `approval.request.${finalStatus}`,
    entityType: "approval_request",
    entityId: requestId,
    metadata: { reason },
  });

  const recipientIds = row?.requesterUserId ? [row.requesterUserId] : [];
  await emitEvent({
    organisationId: orgId,
    eventType: `approval.${finalStatus}`,
    severity: finalStatus === "rejected" ? "warning" : "info",
    source: "approvals",
    title: finalStatus === "approved" ? "Demande approuvée" : "Demande rejetée",
    body: reason ?? undefined,
    payload: { approvalId: requestId, status: finalStatus },
    recipientUserIds: recipientIds,
  });

  return getRequest(orgId, requestId);
}

export interface CancelInput {
  organisationId: string;
  requestId: string;
  actorUserId?: string | null;
  actorAgentId?: string | null;
  reason?: string;
  ipAddress?: string | null;
}

export async function cancelRequest(input: CancelInput) {
  const db = getDatabase();
  const now = new Date();
  const [row] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.id, input.requestId), eq(approvals.organisationId, input.organisationId)))
    .limit(1);
  if (!row) throw new ApiError(404, "APPROVAL_REQUEST_NOT_FOUND", "Request not found");
  if (row.status !== "pending") {
    throw new ApiError(409, "APPROVAL_NOT_PENDING", `Request is ${row.status}`);
  }
  if (input.actorUserId && row.requesterUserId && row.requesterUserId !== input.actorUserId) {
    throw new ApiError(403, "APPROVAL_FORBIDDEN", "Only requester can cancel");
  }

  await db
    .update(approvals)
    .set({ status: "cancelled", cancelledAt: now, decisionReason: input.reason ?? null })
    .where(eq(approvals.id, input.requestId));

  await db
    .update(approvalSteps)
    .set({ status: "skipped" })
    .where(and(eq(approvalSteps.approvalId, input.requestId), eq(approvalSteps.status, "pending")));

  await appendAuditLog({
    organisationId: input.organisationId,
    actorType: input.actorUserId ? "user" : input.actorAgentId ? "agent" : "system",
    actorUserId: input.actorUserId ?? null,
    actorAgentId: input.actorAgentId ?? null,
    action: "approval.request.cancelled",
    entityType: "approval_request",
    entityId: input.requestId,
    metadata: { reason: input.reason ?? null },
    ipAddress: input.ipAddress ?? null,
  });

  return getRequest(input.organisationId, input.requestId);
}

export interface CreateDelegationInput {
  organisationId: string;
  fromUserId: string;
  toUserId: string;
  scopeResourceType?: string;
  reason?: string;
  startAt?: Date;
  endAt: Date;
}

export async function createDelegation(input: CreateDelegationInput) {
  if (input.fromUserId === input.toUserId) {
    throw new ApiError(400, "APPROVAL_DELEGATION_INVALID", "Cannot delegate to self");
  }
  if (input.endAt <= (input.startAt ?? new Date())) {
    throw new ApiError(400, "APPROVAL_DELEGATION_INVALID", "endAt must be after startAt");
  }
  const db = getDatabase();
  const [row] = await db
    .insert(approvalDelegations)
    .values({
      organisationId: input.organisationId,
      fromUserId: input.fromUserId,
      toUserId: input.toUserId,
      scopeResourceType: input.scopeResourceType ?? null,
      reason: input.reason ?? null,
      startAt: input.startAt ?? new Date(),
      endAt: input.endAt,
    })
    .returning();

  await appendAuditLog({
    organisationId: input.organisationId,
    actorType: "user",
    actorUserId: input.fromUserId,
    action: "approval.delegation.created",
    entityType: "approval_delegation",
    entityId: row!.id,
    metadata: { toUserId: input.toUserId, endAt: input.endAt.toISOString() },
  });

  return row!;
}

export async function listDelegations(orgId: string, userId?: string) {
  const db = getDatabase();
  const conditions = [eq(approvalDelegations.organisationId, orgId)];
  if (userId) {
    conditions.push(
      or(eq(approvalDelegations.fromUserId, userId), eq(approvalDelegations.toUserId, userId))!,
    );
  }
  return await db
    .select()
    .from(approvalDelegations)
    .where(and(...conditions))
    .orderBy(desc(approvalDelegations.createdAt));
}

export async function revokeDelegation(orgId: string, delegationId: string, actorUserId: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(approvalDelegations)
    .where(
      and(
        eq(approvalDelegations.id, delegationId),
        eq(approvalDelegations.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!row) throw new ApiError(404, "APPROVAL_DELEGATION_NOT_FOUND", "Delegation not found");
  if (row.fromUserId !== actorUserId) {
    throw new ApiError(403, "APPROVAL_FORBIDDEN", "Only delegator can revoke");
  }
  if (row.revokedAt) return row;
  const [updated] = await db
    .update(approvalDelegations)
    .set({ revokedAt: new Date() })
    .where(eq(approvalDelegations.id, delegationId))
    .returning();

  await appendAuditLog({
    organisationId: orgId,
    actorType: "user",
    actorUserId,
    action: "approval.delegation.revoked",
    entityType: "approval_delegation",
    entityId: delegationId,
  });

  return updated!;
}

export interface ProcessEscalationsResult {
  processed: number;
  escalated: string[];
  autoApproved: string[];
  autoRejected: string[];
}

export async function processEscalations(now: Date = new Date()): Promise<ProcessEscalationsResult> {
  const db = getDatabase();
  const overdue = await db
    .select()
    .from(approvalSteps)
    .where(
      and(
        eq(approvalSteps.status, "pending"),
        lte(approvalSteps.deadlineAt, now),
      ),
    );

  const result: ProcessEscalationsResult = {
    processed: 0,
    escalated: [],
    autoApproved: [],
    autoRejected: [],
  };

  for (const step of overdue) {
    if (!step.deadlineAt) continue;
    const [request] = await db
      .select()
      .from(approvals)
      .where(eq(approvals.id, step.approvalId))
      .limit(1);
    if (!request || request.status !== "pending") continue;

    result.processed++;
    const action = (step.onTimeoutAction as TimeoutAction) ?? "escalate";

    if (action === "approve") {
      await db
        .update(approvalSteps)
        .set({ status: "approved", decision: "approve", decidedAt: now, decisionReason: "auto-approved on timeout" })
        .where(eq(approvalSteps.id, step.id));
      await appendAuditLog({
        organisationId: request.organisationId,
        actorType: "system",
        action: "approval.step.auto_approved",
        entityType: "approval_step",
        entityId: step.id,
        metadata: { approvalId: request.id, reason: "timeout" },
      });
      result.autoApproved.push(step.id);
      await advanceOrComplete(request.id, request.organisationId, step.stepOrder, now);
    } else if (action === "reject") {
      await db
        .update(approvalSteps)
        .set({ status: "rejected", decision: "reject", decidedAt: now, decisionReason: "auto-rejected on timeout" })
        .where(eq(approvalSteps.id, step.id));
      await appendAuditLog({
        organisationId: request.organisationId,
        actorType: "system",
        action: "approval.step.auto_rejected",
        entityType: "approval_step",
        entityId: step.id,
        metadata: { approvalId: request.id, reason: "timeout" },
      });
      result.autoRejected.push(step.id);
      await finalizeRequest(request.id, request.organisationId, "rejected", "Auto-rejected on timeout", now);
    } else {
      const escalatedFromUserIds = (step.eligibleApproverUserIds as string[]) ?? [];
      const newEligible = new Set<string>();
      if (step.escalationToUserId) newEligible.add(step.escalationToUserId);
      if (step.escalationToRole) {
        const rows = await db
          .select({ userId: organisationMembers.userId })
          .from(organisationMembers)
          .where(
            and(
              eq(organisationMembers.organisationId, request.organisationId),
              eq(organisationMembers.role, step.escalationToRole),
            ),
          );
        rows.forEach((r) => newEligible.add(r.userId));
      }
      const existing = new Set(escalatedFromUserIds);
      newEligible.forEach((id) => existing.add(id));

      const extension = 60 * 60_000;
      await db
        .update(approvalSteps)
        .set({
          eligibleApproverUserIds: [...existing],
          deadlineAt: new Date(now.getTime() + extension),
          escalatedFromUserId: escalatedFromUserIds[0] ?? null,
        })
        .where(eq(approvalSteps.id, step.id));

      await appendAuditLog({
        organisationId: request.organisationId,
        actorType: "system",
        action: "approval.step.escalated",
        entityType: "approval_step",
        entityId: step.id,
        metadata: {
          approvalId: request.id,
          escalationToUserId: step.escalationToUserId,
          escalationToRole: step.escalationToRole,
          previousEligible: escalatedFromUserIds,
        },
      });

      await emitEvent({
        organisationId: request.organisationId,
        eventType: "approval.escalated",
        severity: "warning",
        source: "approvals",
        title: `Approbation escaladée: ${request.type}`,
        payload: { approvalId: request.id, stepId: step.id, stepOrder: step.stepOrder },
        recipientUserIds: [...newEligible],
      });

      result.escalated.push(step.id);
    }
  }

  if (result.processed > 0) {
    logger.info({ result }, "[approvals] escalations processed");
  }
  return result;
}

export async function activeDelegationForUser(
  orgId: string,
  userId: string,
  now: Date = new Date(),
) {
  const db = getDatabase();
  const rows = await db
    .select()
    .from(approvalDelegations)
    .where(
      and(
        eq(approvalDelegations.organisationId, orgId),
        eq(approvalDelegations.toUserId, userId),
        isNull(approvalDelegations.revokedAt),
        lte(approvalDelegations.startAt, now),
        gte(approvalDelegations.endAt, now),
      ),
    );
  return rows;
}

export const __test__ = {
  resolveApprovers,
  computeRequiredCount,
};
