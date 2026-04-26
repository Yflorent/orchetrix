import type { Request, Response, NextFunction } from "express";
import { appendAuditLog, type AuditEntry } from "../services/audit.js";
import { logger } from "../utils/logger.js";

const METHOD_ACTION_MAP: Record<string, string> = {
  POST: "create",
  PUT: "update",
  PATCH: "update",
  DELETE: "delete",
};

const ENTITY_ROUTE_PATTERNS: Array<{ pattern: RegExp; entityType: string }> = [
  { pattern: /\/organisations\/([^/]+)\/missions/, entityType: "mission" },
  { pattern: /\/organisations\/([^/]+)\/agents/, entityType: "agent" },
  { pattern: /\/organisations\/([^/]+)/, entityType: "organisation" },
  { pattern: /\/agents\/([^/]+)\/pulse/, entityType: "pulse" },
  { pattern: /\/missions\/([^/]+)/, entityType: "mission" },
  { pattern: /\/pulse-runs\/([^/]+)/, entityType: "pulse" },
];

function extractEntityInfo(req: Request): { entityType: string; entityId: string } | null {
  for (const { pattern, entityType } of ENTITY_ROUTE_PATTERNS) {
    if (pattern.test(req.originalUrl)) {
      const raw =
        req.params["missionId"] ??
        req.params["id"] ??
        req.params["agentId"] ??
        req.params["runId"];
      const idParam = Array.isArray(raw) ? raw[0] : raw;

      if (idParam) {
        return { entityType, entityId: idParam };
      }

      if (req.method === "POST" && req.body?.id) {
        return { entityType, entityId: req.body.id };
      }
    }
  }
  return null;
}

function resolveAction(method: string, path: string): string | null {
  if (path.includes("/checkout")) return "checkout";
  if (path.includes("/release")) return "release";
  if (path.includes("/login")) return "login";
  if (path.includes("/logout")) return "logout";
  if (path.includes("/register")) return "register";
  return METHOD_ACTION_MAP[method] ?? null;
}

export function auditTrail(req: Request, res: Response, next: NextFunction): void {
  if (req.method === "GET" || req.method === "OPTIONS" || req.method === "HEAD") {
    next();
    return;
  }

  if ((req as any)._hasExplicitAudit) {
    next();
    return;
  }

  const originalJson = res.json.bind(res);

  res.json = function (body: unknown) {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const action = resolveAction(req.method, req.originalUrl);
      const entity = extractEntityInfo(req);
      const orgId = req.organisationId ?? req.user?.organisationId;

      if (action && orgId) {
        const entityType = entity?.entityType ?? "unknown";
        const entityId = entity?.entityId ?? (body as Record<string, string>)?.id ?? "unknown";

        const entry: AuditEntry = {
          organisationId: orgId,
          actorType: req.user ? "user" : "system",
          actorUserId: req.user?.sub ?? null,
          action: `${entityType}.${action}`,
          entityType,
          entityId,
          changes: req.method === "PATCH" || req.method === "PUT" ? req.body : null,
          metadata: { method: req.method, path: req.originalUrl },
          ipAddress: (typeof req.ip === "string" ? req.ip : null),
        };

        appendAuditLog(entry).catch((err) => {
          logger.error({ err, entry }, "Failed to write audit log");
        });
      }
    }

    return originalJson(body);
  };

  next();
}
