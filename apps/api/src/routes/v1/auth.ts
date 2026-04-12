import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validation.js";

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(255),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  "/register",
  validate({ body: registerSchema }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.post(
  "/login",
  validate({ body: loginSchema }),
  (_req, res) => {
    res.status(501).json({ message: "Not implemented" });
  },
);

router.post("/refresh", (_req, res) => {
  res.status(501).json({ message: "Not implemented" });
});

router.post("/logout", (_req, res) => {
  res.status(501).json({ message: "Not implemented" });
});

export default router;
