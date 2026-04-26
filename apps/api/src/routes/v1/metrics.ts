import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  collectMetric,
  collectMetricsBatch,
  queryMetricsRaw,
  queryMetricsHourly,
  queryMetricsDaily,
  aggregateHourly,
  aggregateDaily,
} from "../../services/metrics.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgIdParams = z.object({ orgId: z.string().uuid() });

const writeMetricSchema = z.object({
  agentId: z.string().uuid().nullish(),
  missionId: z.string().uuid().nullish(),
  name: z.string().min(1).max(255),
  source: z.string().min(1).max(50),
  value: z.string().regex(/^-?\d+(\.\d+)?$/, "Must be a numeric string"),
  unit: z.string().max(50).nullish(),
  tags: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.string().datetime().optional(),
});

const writeBatchSchema = z.object({
  metrics: z.array(writeMetricSchema).min(1).max(1000),
});

const rawQuerySchema = z.object({
  name: z.string().max(255).optional(),
  source: z.string().max(50).optional(),
  agentId: z.string().uuid().optional(),
  missionId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const aggregatedQuerySchema = z.object({
  name: z.string().max(255).optional(),
  source: z.string().max(50).optional(),
  agentId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(720).optional(),
});

const aggregateActionSchema = z.object({
  hourStart: z.string().datetime().optional(),
  dayStart: z.string().datetime().optional(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/metrics",
  validate({ params: orgIdParams }),
  tenantContext,
  async (_req: Request, res: Response) => {
    res.json({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  },
);

router.post(
  "/organisations/:orgId/metrics",
  validate({ params: orgIdParams, body: writeMetricSchema }),
  tenantContext,
  auditWrite("metric"),
  async (req: Request, res: Response) => {
    const body = writeMetricSchema.parse(req.body);
    const row = await collectMetric({
      organisationId: req.organisationId!,
      agentId: body.agentId ?? null,
      missionId: body.missionId ?? null,
      name: body.name,
      source: body.source,
      value: body.value,
      unit: body.unit ?? null,
      tags: body.tags,
      timestamp: body.timestamp ? new Date(body.timestamp) : new Date(),
    });
    res.status(201).json(row);
  },
);

router.post(
  "/organisations/:orgId/metrics/batch",
  validate({ params: orgIdParams, body: writeBatchSchema }),
  tenantContext,
  auditWrite("metric", "batch"),
  async (req: Request, res: Response) => {
    const { metrics } = writeBatchSchema.parse(req.body);
    const rows = await collectMetricsBatch(
      metrics.map((m) => ({
        organisationId: req.organisationId!,
        agentId: m.agentId ?? null,
        missionId: m.missionId ?? null,
        name: m.name,
        source: m.source,
        value: m.value,
        unit: m.unit ?? null,
        tags: m.tags,
        timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
      })),
    );
    res.status(201).json({ count: rows.length, data: rows });
  },
);

router.get(
  "/organisations/:orgId/metrics/raw",
  validate({ params: orgIdParams, query: rawQuerySchema }),
  tenantContext,
  async (req: Request, res: Response) => {
    const query = rawQuerySchema.parse(req.query);
    const result = await queryMetricsRaw({
      organisationId: req.organisationId!,
      name: query.name,
      source: query.source,
      agentId: query.agentId,
      missionId: query.missionId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      cursor: query.cursor,
      limit: query.limit,
    });
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/metrics/hourly",
  validate({ params: orgIdParams, query: aggregatedQuerySchema }),
  tenantContext,
  async (req: Request, res: Response) => {
    const query = aggregatedQuerySchema.parse(req.query);
    const result = await queryMetricsHourly({
      organisationId: req.organisationId!,
      name: query.name,
      source: query.source,
      agentId: query.agentId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.limit,
    });
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/metrics/daily",
  validate({ params: orgIdParams, query: aggregatedQuerySchema }),
  tenantContext,
  async (req: Request, res: Response) => {
    const query = aggregatedQuerySchema.parse(req.query);
    const result = await queryMetricsDaily({
      organisationId: req.organisationId!,
      name: query.name,
      source: query.source,
      agentId: query.agentId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.limit,
    });
    res.json(result);
  },
);

router.post(
  "/organisations/:orgId/metrics/aggregate",
  validate({ params: orgIdParams, body: aggregateActionSchema }),
  tenantContext,
  auditWrite("metric", "aggregate"),
  async (req: Request, res: Response) => {
    const body = aggregateActionSchema.parse(req.body);
    const results: { hourly?: unknown[]; daily?: unknown[] } = {};

    if (body.hourStart) {
      results.hourly = await aggregateHourly(req.organisationId!, new Date(body.hourStart));
    }
    if (body.dayStart) {
      results.daily = await aggregateDaily(req.organisationId!, new Date(body.dayStart));
    }

    res.json(results);
  },
);

export default router;
