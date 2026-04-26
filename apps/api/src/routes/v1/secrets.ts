import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { requirePermission } from "../../middleware/permission.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  deleteSecret,
  getSecret,
  listSecrets,
  putSecret,
  rotateKek,
} from "../../services/vault.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const orgNameParams = z.object({
  orgId: z.string().uuid(),
  scope: z.string().min(1).max(64),
  name: z.string().min(1).max(255),
});

const putBody = z.object({
  value: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

const listQuery = z.object({ scope: z.string().min(1).max(64).optional() });

function requireAdmin(req: Request) {
  const role = req.user?.role;
  if (role !== "admin" && role !== "owner") {
    throw ApiError.forbidden("Vault admin role required");
  }
}

router.get(
  "/organisations/:orgId/secrets",
  authenticate,
  tenantContext,
  validate({ params: orgParams, query: listQuery }),
  requirePermission("vault", "read"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { scope } = req.query as z.infer<typeof listQuery>;
    const rows = await listSecrets(req.organisationId!, scope);
    res.json({ items: rows });
  },
);

router.put(
  "/organisations/:orgId/secrets/:scope/:name",
  authenticate,
  tenantContext,
  validate({ params: orgNameParams, body: putBody }),
  requirePermission("vault", "write"),
  auditWrite("secret"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { scope, name } = req.params as z.infer<typeof orgNameParams>;
    const body = req.body as z.infer<typeof putBody>;
    const id = await putSecret({
      organisationId: req.organisationId!,
      scope,
      name,
      value: body.value,
      metadata: body.metadata,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
    });
    res.status(201).json({ id });
  },
);

router.get(
  "/organisations/:orgId/secrets/:scope/:name",
  authenticate,
  tenantContext,
  validate({ params: orgNameParams }),
  requirePermission("vault", "read"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { scope, name } = req.params as z.infer<typeof orgNameParams>;
    const value = await getSecret(req.organisationId!, scope, name);
    if (value === null) throw ApiError.notFound("VAULT_SECRET_NOT_FOUND", "Secret not found");
    res.json({ scope, name, value });
  },
);

router.delete(
  "/organisations/:orgId/secrets/:scope/:name",
  authenticate,
  tenantContext,
  validate({ params: orgNameParams }),
  requirePermission("vault", "write"),
  auditWrite("secret"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { scope, name } = req.params as z.infer<typeof orgNameParams>;
    await deleteSecret(req.organisationId!, scope, name);
    res.status(204).end();
  },
);

router.post(
  "/organisations/:orgId/secrets/rotate",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  requirePermission("vault", "write"),
  auditWrite("secret", "rotate"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const result = await rotateKek(req.organisationId!);
    res.json(result);
  },
);

export default router;
