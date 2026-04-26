import type { Request, Response, NextFunction } from "express";
import { ApiError } from "../errors/index.js";
import { getEnv } from "../config/index.js";
import {
  checkUserPermission,
  getEffectivePermissionsForUser,
} from "../services/rbac.js";

function isDevBypass(): boolean {
  const env = getEnv();
  return env.NODE_ENV !== "production" && env.ALLOW_DEV_AUTH;
}

declare global {
  namespace Express {
    interface Request {
      effectivePermissions?: Set<string>;
    }
  }
}

function resolveOrgId(req: Request): string | null {
  return (
    req.organisationId ??
    req.user?.organisationId ??
    (req.params["orgId"] as string | undefined) ??
    null
  );
}

export function requirePermission(resource: string, action: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user?.sub) {
        throw ApiError.unauthorized();
      }
      if (isDevBypass()) {
        return next();
      }
      const orgId = resolveOrgId(req);
      if (!orgId) {
        throw ApiError.badRequest("VALIDATION_ERROR", "Organisation context required");
      }
      const allowed = await checkUserPermission(orgId, req.user.sub, resource, action);
      if (!allowed) {
        throw ApiError.forbidden(
          `Missing permission: ${resource}:${action}`,
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAnyPermission(
  combos: { resource: string; action: string }[],
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user?.sub) {
        throw ApiError.unauthorized();
      }
      if (isDevBypass()) {
        req.effectivePermissions = new Set(["*"]);
        return next();
      }
      const orgId = resolveOrgId(req);
      if (!orgId) {
        throw ApiError.badRequest("VALIDATION_ERROR", "Organisation context required");
      }
      const effective = await getEffectivePermissionsForUser(orgId, req.user.sub);
      req.effectivePermissions = effective.permissionKeys;
      const has = combos.some(({ resource, action }) => {
        const keys = effective.permissionKeys;
        return (
          keys.has("*") ||
          keys.has(`${resource}:${action}`) ||
          keys.has(`${resource}:manage`) ||
          keys.has(`${resource}:*`)
        );
      });
      if (!has) {
        const label = combos.map((c) => `${c.resource}:${c.action}`).join(", ");
        throw ApiError.forbidden(`Missing any permission of: ${label}`);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
