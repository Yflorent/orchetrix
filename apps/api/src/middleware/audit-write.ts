import type { Request, Response, NextFunction } from "express";
import { appendAuditLog, type AuditEntry } from "../services/audit.js";
import { logger } from "../utils/logger.js";

const METHOD_ACTION_MAP: Record<string, string> = {
  POST: "create",
  PUT: "update",
  PATCH: "update",
  DELETE: "delete",
};

export function auditWrite(entityType: string, action?: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    (req as any)._hasExplicitAudit = true;

    const originalJson = res.json.bind(res);

    res.json = function (body: unknown) {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const orgId = req.organisationId ?? req.user?.organisationId;
        if (orgId) {
          const resolvedAction =
            action ?? METHOD_ACTION_MAP[req.method] ?? req.method.toLowerCase();

          const entityId =
            req.params["id"] ??
            req.params[`${entityType}Id`] ??
            (body && typeof body === "object"
              ? (body as Record<string, unknown>).id
              : undefined) ??
            "unknown";

          const entry: AuditEntry = {
            organisationId: orgId,
            actorType: req.user ? "user" : "system",
            actorUserId: req.user?.sub ?? null,
            action: `${entityType}.${resolvedAction}`,
            entityType,
            entityId: String(entityId),
            requestId: req.requestId ?? null,
            changes:
              req.method === "PATCH" || req.method === "PUT"
                ? req.body
                : undefined,
            metadata: { method: req.method, path: req.originalUrl },
            ipAddress: typeof req.ip === "string" ? req.ip : null,
            userAgent: req.headers["user-agent"] ?? null,
          };

          appendAuditLog(entry).catch((err) => {
            logger.error({ err, entry }, "Failed to write audit log");
          });
        }
      }

      return originalJson(body);
    };

    next();
  };
}
