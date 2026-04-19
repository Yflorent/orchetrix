import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { search, type SourceType } from "../../services/search.js";

const router = Router();

router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });

const searchBodySchema = z.object({
  query: z.string().min(2).max(500),
  sourceTypes: z
    .array(z.enum(["mission", "comment", "approval", "audit", "document"]))
    .optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  mode: z.enum(["hybrid", "semantic", "text"]).default("hybrid"),
});

router.use(authenticate);

router.post(
  "/organisations/:orgId/search",
  validate({ params: orgParams, body: searchBodySchema }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { query, sourceTypes, fromDate, toDate, limit, mode } = req.body;

    const result = await search({
      organisationId: orgId,
      query,
      sourceTypes: sourceTypes as SourceType[] | undefined,
      fromDate,
      toDate,
      limit,
      mode,
    });

    res.json(result);
  },
);

export default router;
