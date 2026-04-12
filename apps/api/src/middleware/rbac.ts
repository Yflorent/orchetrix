import type { Request, Response, NextFunction } from "express";
import { ApiError } from "../errors/index.js";

export type Role = "conseil" | "admin" | "manager" | "member" | "viewer";

const ROLE_HIERARCHY: Record<Role, number> = {
  conseil: 4,
  admin: 3,
  manager: 2,
  member: 1,
  viewer: 0,
};

export function requireRole(...allowed: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }

    const userRole = req.user.role as Role | undefined;
    if (!userRole || !allowed.some((r) => ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[r])) {
      throw ApiError.forbidden();
    }

    next();
  };
}
