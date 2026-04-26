import type { Request, Response, NextFunction } from "express";
import { getDatabase, organisations } from "@orchestrix/db";
import { isNull } from "drizzle-orm";
import { ApiError } from "../errors/index.js";

declare global {
  namespace Express {
    interface Request {
      organisationId?: string;
    }
  }
}

async function resolveDefaultOrg(req: Request): Promise<string | null> {
  if (req.user?.organisationId) {
    return req.user.organisationId;
  }
  const db = getDatabase();
  const [first] = await db
    .select({ id: organisations.id })
    .from(organisations)
    .where(isNull(organisations.archivedAt))
    .limit(1);
  return first?.id ?? null;
}

export async function resolveDefaultOrgId(
  req: Request,
  _res: Response,
  next: NextFunction,
  value: string,
) {
  if (value === "default") {
    const resolved = await resolveDefaultOrg(req);
    if (resolved) {
      req.params["orgId"] = resolved;
    }
  }
  next();
}

export async function tenantContext(req: Request, _res: Response, next: NextFunction): Promise<void> {
  let orgId = req.user?.organisationId ?? (req.params["orgId"] as string | undefined);

  if (orgId === "default") {
    const resolved = await resolveDefaultOrg(req);
    if (resolved) {
      orgId = resolved;
      req.params["orgId"] = resolved;
    }
  }

  if (!orgId) {
    throw ApiError.badRequest(
      "VALIDATION_ERROR",
      "Organisation context required",
    );
  }

  req.organisationId = orgId;
  next();
}
