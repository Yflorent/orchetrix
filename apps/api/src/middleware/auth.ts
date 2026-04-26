import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { getEnv } from "../config/index.js";
import { ApiError } from "../errors/index.js";

export interface JwtPayload {
  sub: string;
  organisationId?: string;
  role?: string;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

const DEV_USER_ID = "00000000-0000-4000-8000-000000000001";

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const env = getEnv();

  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    if (
      (env.NODE_ENV === "development" || env.NODE_ENV === "test") &&
      env.ALLOW_DEV_AUTH &&
      req.headers["x-dev-token"] === "dev"
    ) {
      req.user = { sub: DEV_USER_ID, role: "admin" };
      return next();
    }
    throw ApiError.unauthorized("Missing or malformed Authorization header");
  }

  const token = header.slice(7);

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    req.user = payload;
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new ApiError(401, "AUTH_TOKEN_EXPIRED", "Token expired");
    }
    throw ApiError.unauthorized("Invalid token");
  }
}
