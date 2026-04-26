import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, count } from "drizzle-orm";
import { getDatabase, agents, mcpServers } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";

const router = Router();

const agentIdParams = z.object({
  agentId: z.string().uuid(),
});

const mcpServerIdParams = z.object({
  agentId: z.string().uuid(),
  mcpServerId: z.string().uuid(),
});

const transportEnum = z.enum(["stdio", "sse", "streamable-http"]);

const authTypeEnum = z.enum(["none", "bearer", "api_key", "oauth2"]).nullish();

const toolSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
}).passthrough();

const resourceSchema = z.object({
  uri: z.string(),
  name: z.string().optional(),
}).passthrough();

const createMcpServerSchema = z.object({
  name: z.string().min(1).max(255),
  url: z.string().min(1),
  transport: transportEnum.optional().default("stdio"),
  authType: authTypeEnum,
  authConfig: z.record(z.string(), z.unknown()).optional().default({}),
  tools: z.array(toolSchema).optional().default([]),
  resources: z.array(resourceSchema).optional().default([]),
  enabled: z.boolean().optional().default(true),
  preset: z.string().max(50).nullish(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

const updateMcpServerSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  url: z.string().min(1).optional(),
  transport: transportEnum.optional(),
  authType: authTypeEnum,
  authConfig: z.record(z.string(), z.unknown()).optional(),
  tools: z.array(toolSchema).optional(),
  resources: z.array(resourceSchema).optional(),
  enabled: z.boolean().optional(),
  preset: z.string().max(50).nullish(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  enabled: z.enum(["true", "false"]).optional(),
});

interface McpPreset {
  url: string;
  transport: string;
  tools: unknown[];
  resources: unknown[];
  metadata: Record<string, unknown>;
}

const MCP_PRESETS: Record<string, McpPreset> = {
  stitch: {
    url: "npx -y @anthropic-ai/stitch-mcp",
    transport: "stdio",
    tools: [],
    resources: [],
    metadata: { description: "Stitch design system integration" },
  },
  github: {
    url: "npx -y @modelcontextprotocol/server-github",
    transport: "stdio",
    tools: [],
    resources: [],
    metadata: { description: "GitHub repository access" },
  },
  filesystem: {
    url: "npx -y @modelcontextprotocol/server-filesystem",
    transport: "stdio",
    tools: [],
    resources: [],
    metadata: { description: "Local filesystem access" },
  },
};

router.use(authenticate);

async function resolveAgent(agentId: string) {
  const db = getDatabase();
  const [agent] = await db
    .select({ id: agents.id, organisationId: agents.organisationId })
    .from(agents)
    .where(eq(agents.id, agentId))
    .limit(1);
  if (!agent) {
    throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
  }
  return agent;
}

// GET /agents/:agentId/mcp-servers
router.get(
  "/agents/:agentId/mcp-servers",
  validate({ params: agentIdParams, query: listQuerySchema }),
  async (req: Request, res: Response) => {
    const { agentId } = agentIdParams.parse(req.params);
    const agent = await resolveAgent(agentId);
    const db = getDatabase();
    const { page, limit, enabled } = listQuerySchema.parse(req.query);
    const offset = (page - 1) * limit;

    const conditions = [eq(mcpServers.agentId, agent.id)];
    if (enabled !== undefined) {
      conditions.push(eq(mcpServers.enabled, enabled === "true"));
    }

    const where = and(...conditions);

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(mcpServers)
        .where(where)
        .orderBy(mcpServers.createdAt)
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(mcpServers).where(where),
    ]);

    const total = countResult[0]?.total ?? 0;

    res.json({
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  },
);

// POST /agents/:agentId/mcp-servers
router.post(
  "/agents/:agentId/mcp-servers",
  validate({ params: agentIdParams, body: createMcpServerSchema }),
  auditWrite("mcp_server"),
  async (req: Request, res: Response) => {
    const { agentId } = agentIdParams.parse(req.params);
    const agent = await resolveAgent(agentId);
    const db = getDatabase();

    const body = createMcpServerSchema.parse(req.body);
    const preset = body.preset ? MCP_PRESETS[body.preset] : null;

    const values = {
      organisationId: agent.organisationId,
      agentId: agent.id,
      name: body.name,
      url: preset?.url ?? body.url,
      transport: body.transport ?? preset?.transport ?? "stdio",
      authType: body.authType ?? null,
      authConfig: body.authConfig,
      tools: body.tools.length > 0 ? body.tools : (preset?.tools ?? []),
      resources: body.resources.length > 0 ? body.resources : (preset?.resources ?? []),
      enabled: body.enabled,
      preset: body.preset ?? null,
      metadata: { ...(preset?.metadata ?? {}), ...body.metadata },
    };

    const [server] = await db.insert(mcpServers).values(values).returning();
    res.status(201).json(server);
  },
);

// GET /agents/:agentId/mcp-servers/:mcpServerId
router.get(
  "/agents/:agentId/mcp-servers/:mcpServerId",
  validate({ params: mcpServerIdParams }),
  async (req: Request, res: Response) => {
    const { agentId, mcpServerId } = mcpServerIdParams.parse(req.params);
    await resolveAgent(agentId);
    const db = getDatabase();

    const [server] = await db
      .select()
      .from(mcpServers)
      .where(
        and(
          eq(mcpServers.id, mcpServerId),
          eq(mcpServers.agentId, agentId),
        ),
      )
      .limit(1);

    if (!server) {
      throw ApiError.notFound("MCP_SERVER_NOT_FOUND", "MCP server not found");
    }

    res.json(server);
  },
);

// PATCH /agents/:agentId/mcp-servers/:mcpServerId
router.patch(
  "/agents/:agentId/mcp-servers/:mcpServerId",
  validate({ params: mcpServerIdParams, body: updateMcpServerSchema }),
  auditWrite("mcp_server"),
  async (req: Request, res: Response) => {
    const { agentId, mcpServerId } = mcpServerIdParams.parse(req.params);
    await resolveAgent(agentId);
    const db = getDatabase();

    const [existing] = await db
      .select()
      .from(mcpServers)
      .where(
        and(
          eq(mcpServers.id, mcpServerId),
          eq(mcpServers.agentId, agentId),
        ),
      )
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("MCP_SERVER_NOT_FOUND", "MCP server not found");
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    const body = updateMcpServerSchema.parse(req.body);
    if (body.name !== undefined) updates.name = body.name;
    if (body.url !== undefined) updates.url = body.url;
    if (body.transport !== undefined) updates.transport = body.transport;
    if (body.authType !== undefined) updates.authType = body.authType;
    if (body.authConfig !== undefined) updates.authConfig = body.authConfig;
    if (body.tools !== undefined) updates.tools = body.tools;
    if (body.resources !== undefined) updates.resources = body.resources;
    if (body.enabled !== undefined) updates.enabled = body.enabled;
    if (body.preset !== undefined) updates.preset = body.preset;
    if (body.metadata !== undefined) updates.metadata = body.metadata;

    const [updated] = await db
      .update(mcpServers)
      .set(updates)
      .where(eq(mcpServers.id, mcpServerId))
      .returning();

    res.json(updated);
  },
);

// DELETE /agents/:agentId/mcp-servers/:mcpServerId
router.delete(
  "/agents/:agentId/mcp-servers/:mcpServerId",
  validate({ params: mcpServerIdParams }),
  auditWrite("mcp_server"),
  async (req: Request, res: Response) => {
    const { agentId, mcpServerId } = mcpServerIdParams.parse(req.params);
    await resolveAgent(agentId);
    const db = getDatabase();

    const [existing] = await db
      .select({ id: mcpServers.id })
      .from(mcpServers)
      .where(
        and(
          eq(mcpServers.id, mcpServerId),
          eq(mcpServers.agentId, agentId),
        ),
      )
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("MCP_SERVER_NOT_FOUND", "MCP server not found");
    }

    await db.delete(mcpServers).where(eq(mcpServers.id, mcpServerId));
    res.status(204).end();
  },
);

// GET /mcp-presets
router.get(
  "/mcp-presets",
  async (_req: Request, res: Response) => {
    const presets = Object.entries(MCP_PRESETS).map(([key, value]) => ({
      key,
      ...value,
    }));
    res.json({ data: presets });
  },
);

export default router;
