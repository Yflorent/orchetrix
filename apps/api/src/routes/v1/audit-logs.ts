import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { tenantContext } from "../../middleware/tenant.js";
import { queryAuditLogs } from "../../services/audit.js";

const router = Router();

const orgIdParams = z.object({ orgId: z.string().uuid() });

const auditQuerySchema = z.object({
  actorType: z.enum(["agent", "user", "system"]).optional(),
  actorId: z.string().uuid().optional(),
  action: z.string().max(100).optional(),
  entityType: z.string().max(50).optional(),
  entityId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  search: z.string().max(200).optional(),
});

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
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      cursor: query.cursor,
      limit: query.limit,
      search: query.search,
    });
    res.json(result);
  },
);

export default router;
