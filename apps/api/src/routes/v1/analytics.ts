import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, gte, sql, desc } from "drizzle-orm";
import { getDatabase, agents, metricsDaily, metricsHourly } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import {
  getVelocity,
  getThroughput,
  getAvgTime,
  getCostAnalytics,
  getAgentActivity,
  getMissionFlow,
  getPulseStats,
} from "../../services/analytics.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgScopedParams = z.object({
  orgId: z.string().uuid(),
});

const dateRangeQuery = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  agentId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  goalId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const throughputQuery = dateRangeQuery.extend({
  period: z.enum(["day", "week", "month"]).default("week"),
});

const avgTimeQuery = dateRangeQuery.extend({
  groupBy: z.enum(["priority", "project", "agent"]).default("priority"),
});

const costQuery = dateRangeQuery.extend({
  groupBy: z.enum(["goal", "project", "agent"]).default("project"),
});

const pulseStatsQuery = dateRangeQuery.extend({
  period: z.enum(["day", "week", "month"]).default("day"),
});

const missionFlowQuery = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  projectId: z.string().uuid().optional(),
  goalId: z.string().uuid().optional(),
});

router.use(authenticate);

// GET /organisations/:orgId/analytics/velocity
router.get(
  "/organisations/:orgId/analytics/velocity",
  validate({ params: orgScopedParams, query: dateRangeQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, agentId, projectId, goalId, page, limit } =
      dateRangeQuery.parse(req.query);

    const result = await getVelocity(
      orgId,
      { startDate, endDate, agentId, projectId, goalId },
      { page, limit },
    );

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/throughput
router.get(
  "/organisations/:orgId/analytics/throughput",
  validate({ params: orgScopedParams, query: throughputQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, agentId, projectId, goalId, period, page, limit } =
      throughputQuery.parse(req.query);

    const result = await getThroughput(
      orgId,
      { startDate, endDate, agentId, projectId, goalId, period },
      { page, limit },
    );

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/avg-time
router.get(
  "/organisations/:orgId/analytics/avg-time",
  validate({ params: orgScopedParams, query: avgTimeQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, agentId, projectId, goalId, groupBy, page, limit } =
      avgTimeQuery.parse(req.query);

    const result = await getAvgTime(
      orgId,
      { startDate, endDate, agentId, projectId, goalId, groupBy },
      { page, limit },
    );

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/cost
router.get(
  "/organisations/:orgId/analytics/cost",
  validate({ params: orgScopedParams, query: costQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, agentId, projectId, goalId, groupBy, page, limit } =
      costQuery.parse(req.query);

    const result = await getCostAnalytics(
      orgId,
      { startDate, endDate, agentId, projectId, goalId, groupBy },
      { page, limit },
    );

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/agent-activity
router.get(
  "/organisations/:orgId/analytics/agent-activity",
  validate({ params: orgScopedParams, query: dateRangeQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, agentId, projectId, goalId, page, limit } =
      dateRangeQuery.parse(req.query);

    const result = await getAgentActivity(
      orgId,
      { startDate, endDate, agentId, projectId, goalId },
      { page, limit },
    );

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/mission-flow
router.get(
  "/organisations/:orgId/analytics/mission-flow",
  validate({ params: orgScopedParams, query: missionFlowQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, projectId, goalId } =
      missionFlowQuery.parse(req.query);

    const result = await getMissionFlow(orgId, { startDate, endDate, projectId, goalId });

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/pulse-stats
router.get(
  "/organisations/:orgId/analytics/pulse-stats",
  validate({ params: orgScopedParams, query: pulseStatsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { startDate, endDate, agentId, projectId, goalId, period, page, limit } =
      pulseStatsQuery.parse(req.query);

    const result = await getPulseStats(
      orgId,
      { startDate, endDate, agentId, projectId, goalId, period },
      { page, limit },
    );

    res.json(result);
  },
);

// GET /organisations/:orgId/analytics/costs
const costsQuery = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
});

router.get(
  "/organisations/:orgId/analytics/costs",
  validate({ params: orgScopedParams, query: costsQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { days } = costsQuery.parse(req.query);
    const db = getDatabase();

    const since = new Date();
    since.setDate(since.getDate() - days);

    const rows = await db
      .select({
        date: sql<string>`${metricsDaily.bucketDay}::date`,
        agentId: metricsDaily.agentId,
        agentName: agents.name,
        costCents: sql<number>`coalesce(sum(${metricsDaily.sumValue})::int, 0)`,
        count: sql<number>`coalesce(sum(${metricsDaily.count}), 0)::int`,
      })
      .from(metricsDaily)
      .innerJoin(agents, eq(metricsDaily.agentId, agents.id))
      .where(
        and(
          eq(metricsDaily.organisationId, orgId),
          eq(metricsDaily.name, "cost"),
          gte(metricsDaily.bucketDay, since),
        ),
      )
      .groupBy(metricsDaily.bucketDay, metricsDaily.agentId, agents.name)
      .orderBy(desc(metricsDaily.bucketDay));

    res.json({ data: rows });
  },
);

// GET /organisations/:orgId/analytics/hourly-activity
const hourlyActivityQuery = z.object({
  hours: z.coerce.number().int().min(1).max(168).default(24),
});

router.get(
  "/organisations/:orgId/analytics/hourly-activity",
  validate({ params: orgScopedParams, query: hourlyActivityQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { hours } = hourlyActivityQuery.parse(req.query);
    const db = getDatabase();

    const since = new Date();
    since.setHours(since.getHours() - hours);

    const rows = await db
      .select({
        hour: sql<string>`${metricsHourly.bucketHour}`,
        pulses: sql<number>`coalesce(sum(case when ${metricsHourly.name} = 'pulse_count' then ${metricsHourly.count} else 0 end), 0)::int`,
        cost: sql<number>`coalesce(sum(case when ${metricsHourly.name} = 'cost' then ${metricsHourly.sumValue}::numeric else 0 end), 0)`,
      })
      .from(metricsHourly)
      .where(
        and(
          eq(metricsHourly.organisationId, orgId),
          gte(metricsHourly.bucketHour, since),
        ),
      )
      .groupBy(metricsHourly.bucketHour)
      .orderBy(metricsHourly.bucketHour);

    const data = rows.map((r) => ({
      hour: new Date(r.hour).toISOString(),
      pulses: r.pulses,
      cost: Number(r.cost),
    }));

    res.json({ data });
  },
);

export default router;
