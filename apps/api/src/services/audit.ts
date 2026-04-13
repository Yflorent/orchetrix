import { eq, and, gte, lte, desc, lt, type SQL } from "drizzle-orm";
import { getDatabase, auditLogs } from "@orchestrix/db";

export interface AuditEntry {
  organisationId: string;
  actorType: "agent" | "user" | "system";
  actorAgentId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes?: unknown;
  metadata?: unknown;
  ipAddress?: string | null;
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
      changes: entry.changes ?? null,
      metadata: entry.metadata ?? {},
      ipAddress: entry.ipAddress ?? null,
    })
    .returning();
  return row!;
}

export interface AuditQueryFilters {
  organisationId: string;
  actorType?: "agent" | "user" | "system";
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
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

  if (filters.from) {
    conditions.push(gte(auditLogs.createdAt, filters.from));
  }

  if (filters.to) {
    conditions.push(lte(auditLogs.createdAt, filters.to));
  }

  if (filters.cursor) {
    conditions.push(lt(auditLogs.createdAt, new Date(filters.cursor)));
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
