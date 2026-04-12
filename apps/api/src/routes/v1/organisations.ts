import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";

const router = Router();

const createOrganisationSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(63).regex(/^[a-z0-9-]+$/),
  template: z.string().optional(),
});

const orgIdParams = z.object({
  id: z.string().uuid(),
});

router.use(authenticate);

router.post(
  "/",
  validate({ body: createOrganisationSchema }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get("/", (_req, res) => {
  res.status(501).json({ message: "Not implemented" });
});

router.get(
  "/:id",
  validate({ params: orgIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.patch(
  "/:id",
  validate({ params: orgIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.delete(
  "/:id",
  validate({ params: orgIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.get(
  "/:id/dashboard",
  validate({ params: orgIdParams }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

export default router;
