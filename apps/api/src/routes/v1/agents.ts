import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";

const router = Router();

const agentIdParams = z.object({
  id: z.string().uuid(),
});

const orgScopedParams = z.object({
  orgId: z.string().uuid(),
});

router.use(authenticate);

router.post(
  "/organisations/:orgId/agents",
  validate({ params: orgScopedParams }),
  tenantContext,
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/organisations/:orgId/agents",
  validate({ params: orgScopedParams }),
  tenantContext,
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/agents/:id",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.patch(
  "/agents/:id",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.delete(
  "/agents/:id",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/agents/:id/hierarchy",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/agents/:id/metrics",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

export default router;
