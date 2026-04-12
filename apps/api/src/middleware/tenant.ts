import type { Request, Response, NextFunction } from "express";
import { ApiError } from "../errors/index.js";

declare global {
  namespace Express {
    interface Request {
      organisationId?: string;
    }
  }
}

export function tenantContext(req: Request, _res: Response, next: NextFunction): void {
  const orgId = req.user?.organisationId ?? (req.params["orgId"] as string | undefined);

  if (!orgId) {
    throw ApiError.badRequest(
      "VALIDATION_ERROR",
      "Organisation context required",
    );
  }

  req.organisationId = orgId;
  next();
}
