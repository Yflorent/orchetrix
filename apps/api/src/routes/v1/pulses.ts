import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";

const router = Router();

const agentIdParams = z.object({
  id: z.string().uuid(),
});

const runIdParams = z.object({
  runId: z.string().uuid(),
});

router.use(authenticate);

router.post(
  "/agents/:id/pulse",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/agents/:id/pulse-runs",
  validate({ params: agentIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/pulse-runs/:runId",
  validate({ params: runIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/pulse-runs/:runId/logs",
  validate({ params: runIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.post(
  "/pulse-runs/:runId/cancel",
  validate({ params: runIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

export default router;
