import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import {
  cancelRequest,
  createDelegation,
  createPolicy,
  createRequest,
  decide,
  getRequest,
  listDelegations,
  listPolicies,
  listRequests,
  processEscalations,
  revokeDelegation,
  updatePolicy,
  type RequestStatus,
} from "../../services/approvals.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const orgPolicyParams = z.object({ orgId: z.string().uuid(), policyId: z.string().uuid() });
const orgRequestParams = z.object({ orgId: z.string().uuid(), requestId: z.string().uuid() });
const orgRequestStepParams = z.object({
  orgId: z.string().uuid(),
  requestId: z.string().uuid(),
  stepId: z.string().uuid(),
});
const orgDelegationParams = z.object({
  orgId: z.string().uuid(),
  delegationId: z.string().uuid(),
});

const approverRule = z.object({
  type: z.enum(["role", "user", "agent"]),
  value: z.string().min(1).max(255),
});

const policyStep = z.object({
  name: z.string().max(200).optional(),
  strategy: z.enum(["any", "all", "quorum"]).default("any"),
  quorumCount: z.number().int().min(1).optional(),
  approverRules: z.array(approverRule).min(1),
  slaMinutes: z.number().int().min(1).optional(),
  onTimeoutAction: z.enum(["approve", "reject", "escalate"]).default("escalate"),
  escalationToUserId: z.string().uuid().optional(),
  escalationToRole: z.string().max(50).optional(),
});

const createPolicyBody = z.object({
  type: z.string().min(1).max(100),
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  steps: z.array(policyStep).min(1).max(20),
  slaHours: z.number().int().min(1).optional(),
  enabled: z.boolean().default(true),
});

const updatePolicyBody = createPolicyBody.partial();

const createRequestBody = z.object({
  policyId: z.string().uuid(),
  subjectType: z.string().min(1).max(100),
  subjectId: z.string().min(1).max(255),
  title: z.string().max(500).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  reason: z.string().max(2000).optional(),
  requesterAgentId: z.string().uuid().optional(),
});

const listRequestsQuery = z.object({
  status: z.enum(["pending", "approved", "rejected", "cancelled", "escalated"]).optional(),
  type: z.string().max(100).optional(),
  mine: z.enum(["true", "false"]).optional(),
  pending: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const decideBody = z.object({
  decision: z.enum(["approve", "reject", "abstain"]),
  reason: z.string().max(2000).optional(),
});

const cancelBody = z.object({ reason: z.string().max(2000).optional() });

const createDelegationBody = z.object({
  toUserId: z.string().uuid(),
  scopeResourceType: z.string().max(100).optional(),
  reason: z.string().max(2000).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/approvals",
  validate({ params: orgParams }),
  tenantContext,
  async (_req: Request, res: Response) => {
    res.json({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  },
);

// Policies

router.post(
  "/organisations/:orgId/approval-policies",
  validate({ params: orgParams, body: createPolicyBody }),
  tenantContext,
  auditWrite("approval_policy"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof createPolicyBody>;
    const row = await createPolicy({ organisationId: req.organisationId!, ...body });
    res.status(201).json(row);
  },
);

router.get(
  "/organisations/:orgId/approval-policies",
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const type = typeof req.query["type"] === "string" ? req.query["type"] : undefined;
    const rows = await listPolicies(req.organisationId!, type);
    res.json(rows);
  },
);

router.patch(
  "/organisations/:orgId/approval-policies/:policyId",
  validate({ params: orgPolicyParams, body: updatePolicyBody }),
  tenantContext,
  auditWrite("approval_policy"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof updatePolicyBody>;
    const { policyId } = orgPolicyParams.parse(req.params);
    const row = await updatePolicy(policyId, req.organisationId!, body);
    res.json(row);
  },
);

// Requests

router.post(
  "/organisations/:orgId/approval-requests",
  validate({ params: orgParams, body: createRequestBody }),
  tenantContext,
  auditWrite("approval_request"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof createRequestBody>;
    const result = await createRequest({
      organisationId: req.organisationId!,
      policyId: body.policyId,
      subjectType: body.subjectType,
      subjectId: body.subjectId,
      title: body.title,
      data: body.data,
      reason: body.reason,
      requesterUserId: req.user?.sub ?? null,
      requesterAgentId: body.requesterAgentId ?? null,
      ipAddress: req.ip ?? null,
    });
    res.status(201).json(result);
  },
);

router.get(
  "/organisations/:orgId/approval-requests",
  validate({ params: orgParams, query: listRequestsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const q = req.query as z.infer<typeof listRequestsQuery>;
    const rows = await listRequests({
      organisationId: req.organisationId!,
      status: q.status as RequestStatus | undefined,
      type: q.type,
      requesterUserId: q.mine === "true" ? req.user?.sub : undefined,
      pendingForUserId: q.pending === "true" ? req.user?.sub : undefined,
      limit: q.limit,
    });
    res.json(rows);
  },
);

router.get(
  "/organisations/:orgId/approval-requests/:requestId",
  validate({ params: orgRequestParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { requestId } = orgRequestParams.parse(req.params);
    const row = await getRequest(req.organisationId!, requestId);
    res.json(row);
  },
);

router.post(
  "/organisations/:orgId/approval-requests/:requestId/steps/:stepId/decide",
  validate({ params: orgRequestStepParams, body: decideBody }),
  tenantContext,
  auditWrite("approval_request", "decide"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof decideBody>;
    if (!req.user?.sub) throw ApiError.unauthorized();
    const { requestId, stepId } = orgRequestStepParams.parse(req.params);
    const row = await decide({
      organisationId: req.organisationId!,
      requestId,
      stepId,
      decision: body.decision,
      reason: body.reason,
      actorUserId: req.user.sub,
      ipAddress: req.ip ?? null,
    });
    res.json(row);
  },
);

router.post(
  "/organisations/:orgId/approval-requests/:requestId/cancel",
  validate({ params: orgRequestParams, body: cancelBody }),
  tenantContext,
  auditWrite("approval_request", "cancel"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof cancelBody>;
    const { requestId } = orgRequestParams.parse(req.params);
    const row = await cancelRequest({
      organisationId: req.organisationId!,
      requestId,
      actorUserId: req.user?.sub ?? null,
      reason: body.reason,
      ipAddress: req.ip ?? null,
    });
    res.json(row);
  },
);

// Delegations

router.post(
  "/organisations/:orgId/approval-delegations",
  validate({ params: orgParams, body: createDelegationBody }),
  tenantContext,
  auditWrite("approval_delegation"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof createDelegationBody>;
    if (!req.user?.sub) throw ApiError.unauthorized();
    const row = await createDelegation({
      organisationId: req.organisationId!,
      fromUserId: req.user.sub,
      toUserId: body.toUserId,
      scopeResourceType: body.scopeResourceType,
      reason: body.reason,
      startAt: body.startAt ? new Date(body.startAt) : undefined,
      endAt: new Date(body.endAt),
    });
    res.status(201).json(row);
  },
);

router.get(
  "/organisations/:orgId/approval-delegations",
  validate({ params: orgParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const rows = await listDelegations(req.organisationId!, req.user?.sub);
    res.json(rows);
  },
);

router.delete(
  "/organisations/:orgId/approval-delegations/:delegationId",
  validate({ params: orgDelegationParams }),
  tenantContext,
  auditWrite("approval_delegation"),
  async (req: Request, res: Response) => {
    if (!req.user?.sub) throw ApiError.unauthorized();
    const { delegationId } = orgDelegationParams.parse(req.params);
    const row = await revokeDelegation(
      req.organisationId!,
      delegationId,
      req.user.sub,
    );
    res.json(row);
  },
);

// Manual escalation trigger (admin/maintenance)
router.post(
  "/organisations/:orgId/approval-requests/_process-escalations",
  validate({ params: orgParams }),
  tenantContext,
  auditWrite("approval_request", "process_escalations"),
  async (_req: Request, res: Response) => {
    const result = await processEscalations();
    res.json(result);
  },
);

export default router;
