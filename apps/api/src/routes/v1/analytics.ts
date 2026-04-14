import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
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

export default router;
