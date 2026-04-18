import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, ilike, count } from "drizzle-orm";
import { getDatabase, agents, organisations } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { tenantContext } from "../../middleware/tenant.js";
import { ApiError } from "../../errors/index.js";

const router = Router();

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

const updateAgentSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  title: z.string().max(255).nullish(),
  role: agentRoleEnum.optional(),
  icon: z.string().max(10).nullish(),
  status: agentStatusEnum.optional(),
  reportsTo: z.string().uuid().nullish(),
  adapterConfig: z.record(z.string(), z.unknown()).optional(),
  modelId: z.string().max(100).nullish(),
  systemPrompt: z.string().nullish(),
  modelParams: modelParamsSchema.optional(),
  capabilitiesSummary: z.string().nullish(),
  budgetMonthlyCents: z.number().int().min(0).optional(),
});

const listAgentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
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

    res.json(agent);
  },
);

// PATCH /agents/:id
router.patch(
  "/agents/:id",
  validate({ params: agentIdParams, body: updateAgentSchema }),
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
    if (body.adapterConfig !== undefined) updates.adapterConfig = body.adapterConfig;
    if (body.modelId !== undefined) updates.modelId = body.modelId;
    if (body.systemPrompt !== undefined) updates.systemPrompt = body.systemPrompt;
    if (body.modelParams !== undefined) updates.modelParams = body.modelParams;
    if (body.capabilitiesSummary !== undefined)
      updates.capabilitiesSummary = body.capabilitiesSummary;
    if (body.budgetMonthlyCents !== undefined)
      updates.budgetMonthlyCents = body.budgetMonthlyCents;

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

export default router;
