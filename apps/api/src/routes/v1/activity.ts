import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, gte, lte, sql, count } from "drizzle-orm";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { getDatabase, pulses, agents } from "@orchestrix/db";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgScopedParams = z.object({
  orgId: z.string().uuid(),
});

const heatmapQuery = z.object({
  range: z.enum(["week", "month", "quarter"]).default("month"),
});

const pulsesQuery = z.object({
  agentId: z.string().uuid(),
  date: z.string(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/activity/heatmap",
  validate({ params: orgScopedParams, query: heatmapQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { range } = heatmapQuery.parse(req.query);

    const days = range === "week" ? 7 : range === "month" ? 30 : 90;
    const since = new Date();
    since.setDate(since.getDate() - days);

    const orgAgents = await getDatabase()
      .select({ id: agents.id, name: agents.name })
      .from(agents)
      .where(eq(agents.organisationId, orgId));

    const rows = await getDatabase()
      .select({
        agentId: pulses.agentId,
        date: sql<string>`DATE(${pulses.createdAt})`.as("date"),
        count: count(),
      })
      .from(pulses)
      .where(
        and(
          eq(pulses.organisationId, orgId),
          gte(pulses.createdAt, since),
        ),
      )
      .groupBy(pulses.agentId, sql`DATE(${pulses.createdAt})`);

    const agentList = orgAgents.map((a) => ({
      id: a.id,
      name: a.name,
    }));

    const cells = rows.map((r) => ({
      agentId: r.agentId,
      date: r.date,
      count: Number(r.count),
    }));

    res.json({ agents: agentList, cells });
  },
);

router.get(
  "/organisations/:orgId/activity/pulses",
  validate({ params: orgScopedParams, query: pulsesQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { agentId, date } = pulsesQuery.parse(req.query);

    const dayStart = new Date(`${date}T00:00:00Z`);
    const dayEnd = new Date(`${date}T23:59:59.999Z`);

    const rows = await getDatabase()
      .select()
      .from(pulses)
      .where(
        and(
          eq(pulses.organisationId, orgId),
          eq(pulses.agentId, agentId),
          gte(pulses.createdAt, dayStart),
          lte(pulses.createdAt, dayEnd),
        ),
      )
      .orderBy(pulses.createdAt);

    const result = rows.map((p) => ({
      id: p.id,
      type: p.type,
      status: p.status,
      triggeredBy: p.triggeredBy,
      startedAt: p.startedAt?.toISOString() ?? null,
      finishedAt: p.finishedAt?.toISOString() ?? null,
      durationMs: p.durationMs,
      missionId: p.missionId,
      createdAt: p.createdAt.toISOString(),
    }));

    res.json({ pulses: result });
  },
);

export default router;
