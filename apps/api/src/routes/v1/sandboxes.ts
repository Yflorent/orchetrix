import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  createSandbox,
  getSandbox,
  listSandboxes,
  deleteSandbox,
} from "../../services/sandbox.js";

const router = Router();

router.param("orgId", resolveDefaultOrgId);

const orgIdParams = z.object({
  orgId: z.string().uuid(),
});

const sandboxIdParams = z.object({
  orgId: z.string().uuid(),
  sandboxId: z.string().uuid(),
});

const createSandboxSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  ttlHours: z.number().int().min(1).max(720).optional().default(24),
  maxAgents: z.number().int().min(1).max(50).optional().default(5),
  maxMissions: z.number().int().min(1).max(200).optional().default(20),
  config: z.record(z.string(), z.unknown()).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.use(authenticate);

router.post(
  "/organisations/:orgId/sandboxes",
  validate({ params: orgIdParams, body: createSandboxSchema }),
  auditWrite("sandbox"),
  async (req: Request, res: Response) => {
    const { orgId } = req.params;
    const { name, slug, ttlHours, maxAgents, maxMissions, config } = req.body;

    const sandbox = await createSandbox({
      sourceOrganisationId: orgId as string,
      name,
      slug,
      ttlHours,
      maxAgents,
      maxMissions,
      config,
      createdByUserId: (req as any).user?.sub,
    });

    res.status(201).json(sandbox);
  },
);

router.get(
  "/organisations/:orgId/sandboxes",
  validate({ params: orgIdParams, query: listQuerySchema }),
  async (req: Request, res: Response) => {
    const { orgId } = req.params;
    const { page, limit } = listQuerySchema.parse(req.query);

    const result = await listSandboxes(orgId as string, page, limit);
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/sandboxes/:sandboxId",
  validate({ params: sandboxIdParams }),
  async (req: Request, res: Response) => {
    const sandbox = await getSandbox(req.params.sandboxId as string);
    res.json(sandbox);
  },
);

router.delete(
  "/organisations/:orgId/sandboxes/:sandboxId",
  validate({ params: sandboxIdParams }),
  auditWrite("sandbox"),
  async (req: Request, res: Response) => {
    await deleteSandbox(req.params.sandboxId as string);
    res.status(204).end();
  },
);

export default router;
