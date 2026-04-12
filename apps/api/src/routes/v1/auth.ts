import { Router, type Request, type Response } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { validate } from "../../middleware/validation.js";
import { authenticate } from "../../middleware/auth.js";
import * as authService from "../../services/auth.js";

const router = Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    status: 429,
    code: "RATE_LIMIT_EXCEEDED",
    message: "Too many auth attempts, please try again later",
  },
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(1).max(255),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().uuid(),
});

const logoutSchema = z.object({
  refreshToken: z.string().uuid(),
});

router.post(
  "/register",
  authRateLimit,
  validate({ body: registerSchema }),
  async (req: Request, res: Response) => {
    const { email, password, name } = req.body as z.infer<typeof registerSchema>;
    const user = await authService.register(email, password, name);
    res.status(201).json({ user });
  },
);

router.post(
  "/login",
  authRateLimit,
  validate({ body: loginSchema }),
  async (req: Request, res: Response) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const result = await authService.login(email, password, {
      ip: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.json(result);
  },
);

router.post(
  "/refresh",
  validate({ body: refreshSchema }),
  async (req: Request, res: Response) => {
    const { refreshToken } = req.body as z.infer<typeof refreshSchema>;
    const tokens = await authService.refresh(refreshToken, {
      ip: req.ip,
      userAgent: req.get("user-agent"),
    });
    res.json(tokens);
  },
);

router.post(
  "/logout",
  authenticate,
  validate({ body: logoutSchema }),
  async (req: Request, res: Response) => {
    const { refreshToken } = req.body as z.infer<typeof logoutSchema>;
    await authService.logout(refreshToken);
    res.status(204).end();
  },
);

export default router;
