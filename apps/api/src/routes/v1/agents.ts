import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, ilike, count } from "drizzle-orm";
import {
  getDatabase,
  agents,
  organisations,
  agentCapacites,
  capacites,
  knowledgeShares,
  knowledgeDocuments,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { requirePermission } from "../../middleware/permission.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const agentRoleEnum = z.enum([
  "ceo",
  "cto",
  "vp",
  "director",
  "manager",
  "lead",
  "developer",
  "designer",
  "qa",
  "ic",
]);

const agentStatusEnum = z.enum(["idle", "running", "paused", "error"]);

const agentIdParams = z.object({
  id: z.string().uuid(),
});

const orgScopedParams = z.object({
  orgId: z.string().uuid(),
});

const modelParamsSchema = z.object({
  temperature: z.number().min(0).max(2).optional().default(0.7),
  maxTokens: z.number().int().min(1).max(1_000_000).optional().default(4096),
});

const createAgentSchema = z.object({
  name: z.string().min(1).max(255),
  title: z.string().max(255).nullish(),
  role: agentRoleEnum.optional().default("ic"),
  icon: z.string().max(10).nullish(),
  reportsTo: z.string().uuid().nullish(),
  adapterType: z.string().min(1).max(50),
  adapterConfig: z.record(z.string(), z.unknown()).optional().default({}),
  modelId: z.string().max(100).nullish(),
  systemPrompt: z.string().nullish(),
  modelParams: modelParamsSchema.optional(),
  capabilitiesSummary: z.string().nullish(),
  budgetMonthlyCents: z.number().int().min(0).optional().default(0),
});

const pulseConfigSchema = z.object({
  enabled: z.boolean().optional(),
  intervalSec: z.number().int().min(60).max(86_400).optional(),
  maxConcurrentRuns: z.number().int().min(1).max(10).optional(),
  autoTriggerOnAssign: z.boolean().optional(),
});

const adapterTypeEnum = z.enum(["claude", "codex", "gemini", "http", "mock"]);

const updateAgentSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  title: z.string().max(255).nullish(),
  role: agentRoleEnum.optional(),
  icon: z.string().max(10).nullish(),
  status: agentStatusEnum.optional(),
  reportsTo: z.string().uuid().nullish(),
  adapterType: adapterTypeEnum.optional(),
  adapterConfig: z.record(z.string(), z.unknown()).optional(),
  modelId: z.string().max(100).nullish(),
  systemPrompt: z.string().nullish(),
  modelParams: modelParamsSchema.optional(),
  capabilitiesSummary: z.string().nullish(),
  budgetMonthlyCents: z.number().int().min(0).optional(),
  pulseConfig: pulseConfigSchema.optional(),
});

const listAgentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
  role: agentRoleEnum.optional(),
  status: agentStatusEnum.optional(),
  search: z.string().optional(),
});

const reassignSchema = z.object({
  reportsTo: z.string().uuid().nullable(),
});

router.use(authenticate);

// POST /organisations/:orgId/agents
router.post(
  "/organisations/:orgId/agents",
  validate({ params: orgScopedParams, body: createAgentSchema }),
  tenantContext,
  requirePermission("agents", "write"),
  auditWrite("agent"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;

    const [org] = await db
      .select({ id: organisations.id })
      .from(organisations)
      .where(eq(organisations.id, orgId))
      .limit(1);

    if (!org) {
      throw ApiError.notFound("ORGANISATION_NOT_FOUND", "Organisation not found");
    }

    if (req.body.reportsTo) {
      const [manager] = await db
        .select({ id: agents.id })
        .from(agents)
        .where(
          and(eq(agents.id, req.body.reportsTo), eq(agents.organisationId, orgId)),
        )
        .limit(1);

      if (!manager) {
        throw ApiError.badRequest(
          "AGENT_NOT_FOUND",
          "Manager agent (reportsTo) not found in this organisation",
        );
      }
    }

    const [agent] = await db
      .insert(agents)
      .values({
        organisationId: orgId,
        name: req.body.name,
        title: req.body.title ?? null,
        role: req.body.role,
        icon: req.body.icon ?? null,
        reportsTo: req.body.reportsTo ?? null,
        adapterType: req.body.adapterType,
        adapterConfig: req.body.adapterConfig,
        modelId: req.body.modelId ?? null,
        systemPrompt: req.body.systemPrompt ?? null,
        modelParams: req.body.modelParams ?? { temperature: 0.7, maxTokens: 4096 },
        capabilitiesSummary: req.body.capabilitiesSummary ?? null,
        budgetMonthlyCents: req.body.budgetMonthlyCents,
      })
      .returning();

    res.status(201).json(agent);
  },
);

// GET /organisations/:orgId/agents
router.get(
  "/organisations/:orgId/agents",
  validate({ params: orgScopedParams, query: listAgentsQuerySchema }),
  tenantContext,
  requirePermission("agents", "read"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;
    const { page, limit, role, status, search } =
      listAgentsQuerySchema.parse(req.query);
    const offset = (page - 1) * limit;

    const conditions = [eq(agents.organisationId, orgId)];

    if (role) {
      conditions.push(eq(agents.role, role));
    }
    if (status) {
      conditions.push(eq(agents.status, status));
    }
    if (search) {
      conditions.push(ilike(agents.name, `%${search}%`));
    }

    const where = and(...conditions);

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(agents)
        .where(where)
        .orderBy(agents.createdAt)
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(agents).where(where),
    ]);
    const total = countResult[0]?.total ?? 0;

    res.json({
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  },
);

// GET /agents/:id
router.get(
  "/agents/:id",
  validate({ params: agentIdParams }),
  requirePermission("agents", "read"),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, req.params.id as string))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    // Enrich with AgentDetail-shaped fields expected by the web UI. Metrics
    // aggregation is deferred (a real implementation would query missions +
    // pulseMetrics); for now we return safe defaults so the page renders.
    res.json({
      ...agent,
      capabilities: [],
      hierarchy: { manager: null, subordinates: [] },
      metrics: {
        missionsCompleted: 0,
        missionsCompletedThisMonth: 0,
        successRate: 0,
        averageTimeHours: 0,
        averageTimeDeltaHours: 0,
        inProgress: 0,
        inProgressHighPriority: 0,
      },
      recentMissions: [],
    });
  },
);

// PATCH /agents/:id
router.patch(
  "/agents/:id",
  validate({ params: agentIdParams, body: updateAgentSchema }),
  requirePermission("agents", "write"),
  auditWrite("agent"),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [existing] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, req.params.id as string))
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    if (req.body.reportsTo !== undefined && req.body.reportsTo !== null) {
      if (req.body.reportsTo === req.params.id) {
        throw ApiError.badRequest(
          "AGENT_SELF_REPORT",
          "An agent cannot report to itself",
        );
      }

      const [manager] = await db
        .select({ id: agents.id })
        .from(agents)
        .where(
          and(
            eq(agents.id, req.body.reportsTo),
            eq(agents.organisationId, existing.organisationId),
          ),
        )
        .limit(1);

      if (!manager) {
        throw ApiError.badRequest(
          "AGENT_NOT_FOUND",
          "Manager agent (reportsTo) not found in this organisation",
        );
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    const body = req.body;
    if (body.name !== undefined) updates.name = body.name;
    if (body.title !== undefined) updates.title = body.title;
    if (body.role !== undefined) updates.role = body.role;
    if (body.icon !== undefined) updates.icon = body.icon;
    if (body.status !== undefined) updates.status = body.status;
    if (body.reportsTo !== undefined) updates.reportsTo = body.reportsTo;
    if (body.adapterType !== undefined) updates.adapterType = body.adapterType;
    if (body.adapterConfig !== undefined) updates.adapterConfig = body.adapterConfig;
    if (body.modelId !== undefined) updates.modelId = body.modelId;
    if (body.systemPrompt !== undefined) updates.systemPrompt = body.systemPrompt;
    if (body.modelParams !== undefined) updates.modelParams = body.modelParams;
    if (body.capabilitiesSummary !== undefined)
      updates.capabilitiesSummary = body.capabilitiesSummary;
    if (body.budgetMonthlyCents !== undefined)
      updates.budgetMonthlyCents = body.budgetMonthlyCents;
    if (body.pulseConfig !== undefined) {
      const current = (existing.pulseConfig as Record<string, unknown>) ?? {};
      updates.pulseConfig = { ...current, ...body.pulseConfig };
    }

    const [updated] = await db
      .update(agents)
      .set(updates)
      .where(eq(agents.id, req.params.id as string))
      .returning();

    res.json(updated);
  },
);

// DELETE /agents/:id
router.delete(
  "/agents/:id",
  validate({ params: agentIdParams }),
  requirePermission("agents", "delete"),
  auditWrite("agent"),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [existing] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, req.params.id as string))
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    await db
      .update(agents)
      .set({ reportsTo: null })
      .where(eq(agents.reportsTo, req.params.id as string));

    await db.delete(agents).where(eq(agents.id, req.params.id as string));

    res.status(204).end();
  },
);

// GET /agents/:id/chain-of-command
router.get(
  "/agents/:id/chain-of-command",
  validate({ params: agentIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, req.params.id as string))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    const chain: Array<{
      id: string;
      name: string;
      title: string | null;
      role: string;
    }> = [];

    let currentId = agent.reportsTo;
    const visited = new Set<string>();

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const [manager] = await db
        .select({
          id: agents.id,
          name: agents.name,
          title: agents.title,
          role: agents.role,
          reportsTo: agents.reportsTo,
        })
        .from(agents)
        .where(eq(agents.id, currentId))
        .limit(1);

      if (!manager) break;

      chain.push({
        id: manager.id,
        name: manager.name,
        title: manager.title,
        role: manager.role,
      });
      currentId = manager.reportsTo;
    }

    const subordinates = await db
      .select({
        id: agents.id,
        name: agents.name,
        title: agents.title,
        role: agents.role,
        status: agents.status,
      })
      .from(agents)
      .where(eq(agents.reportsTo, req.params.id as string));

    res.json({
      agent: {
        id: agent.id,
        name: agent.name,
        title: agent.title,
        role: agent.role,
      },
      chain,
      subordinates,
    });
  },
);

// PATCH /agents/:id/reassign
router.patch(
  "/agents/:id/reassign",
  validate({ params: agentIdParams, body: reassignSchema }),
  requirePermission("agents", "write"),
  auditWrite("agent", "reassign"),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [agent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, req.params.id as string))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    if (req.body.reportsTo !== null) {
      if (req.body.reportsTo === req.params.id) {
        throw ApiError.badRequest(
          "AGENT_SELF_REPORT",
          "An agent cannot report to itself",
        );
      }

      const [manager] = await db
        .select({ id: agents.id })
        .from(agents)
        .where(
          and(
            eq(agents.id, req.body.reportsTo),
            eq(agents.organisationId, agent.organisationId),
          ),
        )
        .limit(1);

      if (!manager) {
        throw ApiError.badRequest(
          "AGENT_NOT_FOUND",
          "Manager agent not found in this organisation",
        );
      }
    }

    const [updated] = await db
      .update(agents)
      .set({ reportsTo: req.body.reportsTo, updatedAt: new Date() })
      .where(eq(agents.id, req.params.id as string))
      .returning();

    res.json(updated);
  },
);

// ========== AGENT CAPACITES (SKILLS) ==========

// GET /agents/:id/capacites
router.get(
  "/agents/:id/capacites",
  validate({ params: agentIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const agentId = req.params.id as string;

    const [agent] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    const items = await db
      .select({
        capaciteId: agentCapacites.capaciteId,
        config: agentCapacites.config,
        pinVersion: agentCapacites.pinVersion,
        installedAt: agentCapacites.installedAt,
        name: capacites.name,
        slug: capacites.slug,
        description: capacites.description,
        type: capacites.type,
        category: capacites.category,
        version: capacites.version,
        icon: capacites.icon,
      })
      .from(agentCapacites)
      .innerJoin(capacites, eq(agentCapacites.capaciteId, capacites.id))
      .where(eq(agentCapacites.agentId, agentId));

    res.json({ data: items });
  },
);

// POST /agents/:id/capacites
router.post(
  "/agents/:id/capacites",
  validate({
    params: agentIdParams,
    body: z.object({
      capaciteId: z.string().uuid(),
      config: z.record(z.string(), z.unknown()).optional(),
      pinVersion: z.boolean().optional(),
    }),
  }),
  requirePermission("agents", "write"),
  auditWrite("agent_capacite"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const agentId = req.params.id as string;
    const { capaciteId, config, pinVersion } = req.body;

    const [agent] = await db
      .select({ id: agents.id, organisationId: agents.organisationId })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    const [cap] = await db
      .select({ id: capacites.id })
      .from(capacites)
      .where(eq(capacites.id, capaciteId))
      .limit(1);

    if (!cap) {
      throw ApiError.notFound("CAPACITE_NOT_FOUND", "Capacite not found");
    }

    const existing = await db
      .select({ agentId: agentCapacites.agentId })
      .from(agentCapacites)
      .where(and(eq(agentCapacites.agentId, agentId), eq(agentCapacites.capaciteId, capaciteId)))
      .limit(1);

    if (existing.length > 0) {
      throw ApiError.conflict("AGENT_CAPACITE_EXISTS", "This capacite is already assigned to this agent");
    }

    await db.insert(agentCapacites).values({
      agentId,
      capaciteId,
      config: config ?? {},
      pinVersion: pinVersion ?? false,
    });

    res.status(201).json({ agentId, capaciteId });
  },
);

// DELETE /agents/:id/capacites/:capaciteId
router.delete(
  "/agents/:id/capacites/:capaciteId",
  validate({
    params: z.object({ id: z.string().uuid(), capaciteId: z.string().uuid() }),
  }),
  requirePermission("agents", "write"),
  auditWrite("agent_capacite"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id: agentId, capaciteId } = req.params as { id: string; capaciteId: string };

    const deleted = await db
      .delete(agentCapacites)
      .where(and(eq(agentCapacites.agentId, agentId), eq(agentCapacites.capaciteId, capaciteId)))
      .returning();

    if (deleted.length === 0) {
      throw ApiError.notFound("AGENT_CAPACITE_NOT_FOUND", "Agent capacite assignment not found");
    }

    res.status(204).end();
  },
);

// ========== AGENT KNOWLEDGE ==========

// GET /agents/:id/knowledge
router.get(
  "/agents/:id/knowledge",
  validate({ params: agentIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const agentId = req.params.id as string;

    const [agent] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    const items = await db
      .select({
        shareId: knowledgeShares.id,
        documentId: knowledgeShares.documentId,
        permission: knowledgeShares.permission,
        createdAt: knowledgeShares.createdAt,
        title: knowledgeDocuments.title,
        slug: knowledgeDocuments.slug,
        sourceType: knowledgeDocuments.sourceType,
        summary: knowledgeDocuments.summary,
        status: knowledgeDocuments.status,
        chunkCount: knowledgeDocuments.chunkCount,
      })
      .from(knowledgeShares)
      .innerJoin(knowledgeDocuments, eq(knowledgeShares.documentId, knowledgeDocuments.id))
      .where(eq(knowledgeShares.targetAgentId, agentId));

    res.json({ data: items });
  },
);

// POST /agents/:id/knowledge
router.post(
  "/agents/:id/knowledge",
  validate({
    params: agentIdParams,
    body: z.object({
      documentId: z.string().uuid(),
      permission: z.enum(["read", "write"]).default("read"),
    }),
  }),
  requirePermission("agents", "write"),
  auditWrite("knowledge_share"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const agentId = req.params.id as string;
    const { documentId, permission } = req.body;

    const [agent] = await db
      .select({ id: agents.id, organisationId: agents.organisationId })
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    const [doc] = await db
      .select({ id: knowledgeDocuments.id, organisationId: knowledgeDocuments.organisationId })
      .from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.id, documentId))
      .limit(1);

    if (!doc) {
      throw ApiError.notFound("DOCUMENT_NOT_FOUND", "Knowledge document not found");
    }

    const [share] = await db
      .insert(knowledgeShares)
      .values({
        documentId,
        organisationId: agent.organisationId,
        shareType: "agent",
        targetAgentId: agentId,
        permission,
      })
      .returning();

    res.status(201).json(share);
  },
);

// DELETE /agents/:id/knowledge/:shareId
router.delete(
  "/agents/:id/knowledge/:shareId",
  validate({
    params: z.object({ id: z.string().uuid(), shareId: z.string().uuid() }),
  }),
  requirePermission("agents", "write"),
  auditWrite("knowledge_share"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { shareId } = req.params as { id: string; shareId: string };

    const deleted = await db
      .delete(knowledgeShares)
      .where(eq(knowledgeShares.id, shareId))
      .returning();

    if (deleted.length === 0) {
      throw ApiError.notFound("KNOWLEDGE_SHARE_NOT_FOUND", "Knowledge share not found");
    }

    res.status(204).end();
  },
);

export default router;
