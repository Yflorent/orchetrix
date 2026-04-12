import rateLimit from "express-rate-limit";
import { getEnv } from "../config/index.js";

export function createRateLimiter() {
  const env = getEnv();
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      status: 429,
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests, please try again later",
    },
  });
}
