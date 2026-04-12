import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";

const router = Router();

const missionIdParams = z.object({
  id: z.string().uuid(),
});

const orgScopedParams = z.object({
  orgId: z.string().uuid(),
});

const createMissionSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
  status: z
    .enum(["backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled"])
    .default("todo"),
  assigneeAgentId: z.string().uuid().optional(),
  parentId: z.string().uuid().optional(),
  goalId: z.string().uuid().optional(),
});

const listMissionsQuery = z.object({
  status: z.string().optional(),
  assigneeAgentId: z.string().uuid().optional(),
  priority: z.string().optional(),
  q: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.use(authenticate);

router.post(
  "/organisations/:orgId/missions",
  validate({ params: orgScopedParams, body: createMissionSchema }),
  tenantContext,
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/organisations/:orgId/missions",
  validate({ params: orgScopedParams, query: listMissionsQuery }),
  tenantContext,
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/missions/:id",
  validate({ params: missionIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.patch(
  "/missions/:id",
  validate({ params: missionIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.post(
  "/missions/:id/checkout",
  validate({ params: missionIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.post(
  "/missions/:id/release",
  validate({ params: missionIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/missions/:id/comments",
  validate({ params: missionIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.post(
  "/missions/:id/comments",
  validate({ params: missionIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

export default router;
