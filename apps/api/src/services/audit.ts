import { eq, and, gte, lte, desc, lt, sql, type SQL } from "drizzle-orm";
import { getDatabase, auditLogs } from "@orchestrix/db";
import { indexEntityForSearch } from "./search-indexing.js";

export interface AuditEntry {
  organisationId: string;
  actorType: "agent" | "user" | "system";
  actorAgentId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  severity?: string;
  requestId?: string | null;
  changes?: unknown;
  metadata?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function appendAuditLog(entry: AuditEntry) {
  const db = getDatabase();
  const [row] = await db
    .insert(auditLogs)
    .values({
      organisationId: entry.organisationId,
      actorType: entry.actorType,
      actorAgentId: entry.actorAgentId ?? null,
      actorUserId: entry.actorUserId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      severity: entry.severity ?? "info",
      requestId: entry.requestId ?? null,
      changes: entry.changes ?? null,
      metadata: entry.metadata ?? {},
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
    })
    .returning();

  indexEntityForSearch(entry.organisationId, "audit", row!.id, `${entry.action} on ${entry.entityType}`,
    JSON.stringify({ action: entry.action, entityType: entry.entityType, changes: entry.changes, metadata: entry.metadata }), {
      parentId: entry.entityId,
      metadata: { severity: entry.severity ?? "info", actorType: entry.actorType, actorAgentId: entry.actorAgentId, actorUserId: entry.actorUserId, action: entry.action },
      sourceCreatedAt: row!.createdAt ? new Date(row!.createdAt) : null,
    }).catch(() => {});

  return row!;
}

export interface AuditQueryFilters {
  organisationId: string;
  actorType?: "agent" | "user" | "system";
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  severity?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
  limit?: number;
  search?: string;
}

export async function queryAuditLogs(filters: AuditQueryFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 50, 200);

  const conditions: SQL[] = [eq(auditLogs.organisationId, filters.organisationId)];

  if (filters.actorType) {
    conditions.push(eq(auditLogs.actorType, filters.actorType));
  }

  if (filters.actorId) {
    if (filters.actorType === "agent") {
      conditions.push(eq(auditLogs.actorAgentId, filters.actorId));
    } else if (filters.actorType === "user") {
      conditions.push(eq(auditLogs.actorUserId, filters.actorId));
    }
  }

  if (filters.action) {
    conditions.push(eq(auditLogs.action, filters.action));
  }

  if (filters.entityType) {
    conditions.push(eq(auditLogs.entityType, filters.entityType));
  }

  if (filters.entityId) {
    conditions.push(eq(auditLogs.entityId, filters.entityId));
  }

  if (filters.severity) {
    conditions.push(eq(auditLogs.severity, filters.severity));
  }

  if (filters.from) {
    conditions.push(gte(auditLogs.createdAt, filters.from));
  }

  if (filters.to) {
    conditions.push(lte(auditLogs.createdAt, filters.to));
  }

  if (filters.cursor) {
    conditions.push(lt(auditLogs.createdAt, new Date(filters.cursor)));
  }

  if (filters.search) {
    const tsQuery = filters.search
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9À-ÿ_.-]/g, ""))
      .filter(Boolean)
      .join(" & ");
    if (tsQuery) {
      conditions.push(
        sql`${auditLogs.searchVector} @@ to_tsquery('simple', ${tsQuery})`,
      );
    }
  }

  const rows = await db
    .select()
    .from(auditLogs)
    .where(and(...conditions))
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const data = hasMore ? rows.slice(0, pageSize) : rows;
  const nextCursor = hasMore && data.length > 0 ? data[data.length - 1]!.createdAt.toISOString() : null;

  return { data, nextCursor, hasMore };
}

export async function queryAllAuditLogs(filters: Omit<AuditQueryFilters, "cursor" | "limit">) {
  const db = getDatabase();
  const maxExport = 10_000;

  const conditions: SQL[] = [eq(auditLogs.organisationId, filters.organisationId)];

  if (filters.actorType) conditions.push(eq(auditLogs.actorType, filters.actorType));
  if (filters.actorId) {
    if (filters.actorType === "agent") conditions.push(eq(auditLogs.actorAgentId, filters.actorId));
    else if (filters.actorType === "user") conditions.push(eq(auditLogs.actorUserId, filters.actorId));
  }
  if (filters.action) conditions.push(eq(auditLogs.action, filters.action));
  if (filters.entityType) conditions.push(eq(auditLogs.entityType, filters.entityType));
  if (filters.entityId) conditions.push(eq(auditLogs.entityId, filters.entityId));
  if (filters.severity) conditions.push(eq(auditLogs.severity, filters.severity));
  if (filters.from) conditions.push(gte(auditLogs.createdAt, filters.from));
  if (filters.to) conditions.push(lte(auditLogs.createdAt, filters.to));

  if (filters.search) {
    const tsQuery = filters.search
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9À-ÿ_.-]/g, ""))
      .filter(Boolean)
      .join(" & ");
    if (tsQuery) {
      conditions.push(
        sql`${auditLogs.searchVector} @@ to_tsquery('simple', ${tsQuery})`,
      );
    }
  }

  return db
    .select()
    .from(auditLogs)
    .where(and(...conditions))
    .orderBy(desc(auditLogs.createdAt))
    .limit(maxExport);
}

export function auditLogsToCsv(
  rows: Array<Record<string, unknown>>,
): string {
  const headers = [
    "id",
    "created_at",
    "actor_type",
    "actor_agent_id",
    "actor_user_id",
    "action",
    "entity_type",
    "entity_id",
    "severity",
    "ip_address",
    "changes",
    "metadata",
  ];

  const escapeCsv = (val: unknown): string => {
    if (val == null) return "";
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(
      headers
        .map((h) => {
          const camelKey = h.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
          return escapeCsv(row[camelKey]);
        })
        .join(","),
    );
  }
  return lines.join("\n");
}

export async function deleteAuditLogsBefore(organisationId: string, before: Date): Promise<number> {
  const db = getDatabase();
  const result = await db
    .delete(auditLogs)
    .where(
      and(
        eq(auditLogs.organisationId, organisationId),
        lt(auditLogs.createdAt, before),
      ),
    )
    .returning();
  return result.length;
}
