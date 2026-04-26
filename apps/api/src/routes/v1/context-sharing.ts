import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  previewContextInjection,
  invalidateContextCache,
  clearContextCache,
  getContextCacheStats,
  getOrgKnowledgeSettings,
  updateOrgKnowledgeConfig,
} from "../../services/context-sharing.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });

const previewBody = z.object({
  agentId: z.string().uuid(),
  missionId: z.string().uuid().optional(),
  missionTitle: z.string().optional(),
  missionDescription: z.string().nullable().optional(),
  maxTokens: z.number().int().positive().max(16000).optional(),
  maxChunks: z.number().int().positive().max(50).optional(),
  tagIds: z.array(z.string().uuid()).optional(),
});

const invalidateBody = z.object({
  agentId: z.string().uuid(),
  missionId: z.string().uuid().optional(),
});

const knowledgeConfigBody = z.object({
  enabled: z.boolean().optional(),
  maxTokens: z.number().int().positive().max(16000).optional(),
  maxChunks: z.number().int().positive().max(50).optional(),
  similarityThreshold: z.number().min(0).max(1).optional(),
  cacheTtlSec: z.number().int().min(0).max(3600).optional(),
  defaultTagIds: z.array(z.string().uuid()).optional(),
});

// GET /organisations/:orgId/context/config
router.get(
  "/organisations/:orgId/context/config",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  async (req: Request, res: Response) => {
    const { orgId } = req.params;
    const settings = await getOrgKnowledgeSettings(orgId as string);
    res.json(settings);
  },
);

// PATCH /organisations/:orgId/context/config
router.patch(
  "/organisations/:orgId/context/config",
  authenticate,
  tenantContext,
  validate({ params: orgParams, body: knowledgeConfigBody }),
  auditWrite("context_config", "update"),
  async (req: Request, res: Response) => {
    const { orgId } = req.params;
    const updated = await updateOrgKnowledgeConfig(orgId as string, req.body);
    res.json(updated);
  },
);

// POST /organisations/:orgId/context/preview
router.post(
  "/organisations/:orgId/context/preview",
  authenticate,
  tenantContext,
  validate({ params: orgParams, body: previewBody }),
  auditWrite("context", "preview"),
  async (req: Request, res: Response) => {
    const { orgId } = req.params;
    const body = req.body;

    const result = await previewContextInjection({
      agentId: body.agentId,
      organisationId: orgId as string,
      missionId: body.missionId,
      missionTitle: body.missionTitle,
      missionDescription: body.missionDescription,
      maxTokens: body.maxTokens,
      maxChunks: body.maxChunks,
      tagIds: body.tagIds,
    });

    res.json(result);
  },
);

// POST /organisations/:orgId/context/invalidate
router.post(
  "/organisations/:orgId/context/invalidate",
  authenticate,
  tenantContext,
  validate({ params: orgParams, body: invalidateBody }),
  auditWrite("context_cache", "invalidate"),
  async (req: Request, res: Response) => {
    const body = req.body;
    invalidateContextCache(body.agentId, body.missionId);
    res.json({ ok: true });
  },
);

// DELETE /organisations/:orgId/context/cache
router.delete(
  "/organisations/:orgId/context/cache",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  auditWrite("context_cache", "delete"),
  async (_req: Request, res: Response) => {
    clearContextCache();
    res.json({ ok: true });
  },
);

// GET /organisations/:orgId/context/cache/stats
router.get(
  "/organisations/:orgId/context/cache/stats",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  async (_req: Request, res: Response) => {
    res.json(getContextCacheStats());
  },
);

export default router;
