import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  queryAuditLogs,
  queryAllAuditLogs,
  auditLogsToCsv,
  deleteAuditLogsBefore,
} from "../../services/audit.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgIdParams = z.object({ orgId: z.string().uuid() });

const auditQuerySchema = z.object({
  actorType: z.enum(["agent", "user", "system"]).optional(),
  actorId: z.string().uuid().optional(),
  action: z.string().max(100).optional(),
  entityType: z.string().max(50).optional(),
  entityId: z.string().uuid().optional(),
  severity: z.enum(["info", "warning", "error", "critical"]).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  search: z.string().max(200).optional(),
});

const exportQuerySchema = auditQuerySchema.omit({ cursor: true, limit: true });

router.use(authenticate);

// GET /organisations/:orgId/audit-logs
router.get(
  "/organisations/:orgId/audit-logs",
  validate({ params: orgIdParams, query: auditQuerySchema }),
  tenantContext,
  async (req: Request, res: Response) => {
    const query = auditQuerySchema.parse(req.query);
    const result = await queryAuditLogs({
      organisationId: req.organisationId!,
      actorType: query.actorType,
      actorId: query.actorId,
      action: query.action,
      entityType: query.entityType,
      entityId: query.entityId,
      severity: query.severity,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      cursor: query.cursor,
      limit: query.limit,
      search: query.search,
    });
    res.json(result);
  },
);

// GET /organisations/:orgId/audit-logs/export?format=csv|json
router.get(
  "/organisations/:orgId/audit-logs/export",
  validate({ params: orgIdParams, query: exportQuerySchema.extend({ format: z.enum(["csv", "json"]).default("json") }) }),
  tenantContext,
  async (req: Request, res: Response) => {
    const query = exportQuerySchema.extend({ format: z.enum(["csv", "json"]).default("json") }).parse(req.query);
    const rows = await queryAllAuditLogs({
      organisationId: req.organisationId!,
      actorType: query.actorType,
      actorId: query.actorId,
      action: query.action,
      entityType: query.entityType,
      entityId: query.entityId,
      severity: query.severity,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      search: query.search,
    });

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

    if (query.format === "csv") {
      const csv = auditLogsToCsv(rows as Array<Record<string, unknown>>);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="audit-logs-${timestamp}.csv"`);
      res.send(csv);
    } else {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="audit-logs-${timestamp}.json"`);
      res.json({ data: rows, exportedAt: new Date().toISOString(), count: rows.length });
    }
  },
);

// DELETE /organisations/:orgId/audit-logs/retention
router.delete(
  "/organisations/:orgId/audit-logs/retention",
  validate({
    params: orgIdParams,
    body: z.object({ before: z.string().datetime() }),
  }),
  tenantContext,
  auditWrite("audit_log", "retention_delete"),
  async (req: Request, res: Response) => {
    const { before } = req.body as { before: string };
    const deleted = await deleteAuditLogsBefore(req.organisationId!, new Date(before));
    res.json({ deleted, before });
  },
);

export default router;
