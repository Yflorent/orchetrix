import { and, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import {
  getDatabase,
  notifications,
  notificationEvents,
  notificationPreferences,
  notificationRoutingRules,
  organisationMembers,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";
import {
  emitToUser,
  emitToOrganisation,
  emitReadToUser,
  emitAllReadToUser,
  emitUnreadCountToUser,
  emitUnreadToUser,
  emitArchivedToUser,
  type NotificationPayload,
} from "../realtime/socket-server.js";
import { queueNotificationEmail } from "../email/service.js";
import { logger } from "../utils/logger.js";
import {
  dispatchToProvider,
  type IntegrationProvider,
} from "./integrations.js";

type NotificationRow = typeof notifications.$inferSelect;

function toPayload(row: NotificationRow): NotificationPayload {
  return {
    id: row.id,
    organisationId: row.organisationId,
    recipientUserId: row.recipientUserId,
    recipientAgentId: row.recipientAgentId,
    type: row.type,
    title: row.title,
    body: row.body,
    data: row.data,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
  };
}

async function unreadCountForUser(orgId: string, userId: string): Promise<number> {
  const db = getDatabase();
  const [row] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(notifications)
    .where(
      and(
        eq(notifications.organisationId, orgId),
        eq(notifications.recipientUserId, userId),
        isNull(notifications.readAt),
        isNull(notifications.archivedAt),
      ),
    );
  return Number(row?.c ?? 0);
}

async function broadcastNew(row: NotificationRow): Promise<void> {
  const payload = toPayload(row);
  if (payload.recipientUserId) {
    emitToUser(payload.recipientUserId, payload);
    const count = await unreadCountForUser(payload.organisationId, payload.recipientUserId);
    emitUnreadCountToUser(payload.recipientUserId, count);
  } else if (!payload.recipientAgentId) {
    emitToOrganisation(payload.organisationId, payload);
  }

  const channels = Array.isArray(row.channelsSent) ? (row.channelsSent as string[]) : [];
  if (channels.includes("email") && row.recipientUserId) {
    queueNotificationEmail({ notification: row }).catch((err) =>
      logger.error({ err, notificationId: row.id }, "[email] queue failed"),
    );
  }
  for (const provider of ["slack", "discord"] as IntegrationProvider[]) {
    if (!channels.includes(provider)) continue;
    const data = (row.data ?? {}) as Record<string, unknown>;
    dispatchToProvider(
      row.organisationId,
      provider,
      {
        title: row.title,
        body: row.body,
        eventType: row.type,
        severity: typeof data["severity"] === "string" ? (data["severity"] as string) : undefined,
        data,
      },
      row.id,
    ).catch((err) =>
      logger.error({ err, provider, notificationId: row.id }, "[integrations] dispatch failed"),
    );
  }
}

export type Channel = "in_app" | "email" | "slack" | "discord" | "webhook";
export const CHANNELS: Channel[] = ["in_app", "email", "slack", "discord", "webhook"];

// ── Events ─────────────────────────────────────────────────

export interface EmitEventInput {
  organisationId: string;
  eventType: string;
  severity?: string;
  source?: string;
  payload?: Record<string, unknown>;
  title?: string;
  body?: string;
  recipientUserIds?: string[];
  recipientAgentIds?: string[];
}

interface RoutingRuleRow {
  id: string;
  eventType: string;
  channels: unknown;
  conditions: unknown;
  recipients: unknown;
  enabled: boolean;
  priority: string;
}

function matchesConditions(
  conditions: Record<string, unknown> | null,
  payload: Record<string, unknown>,
): boolean {
  if (!conditions) return true;
  for (const [key, expected] of Object.entries(conditions)) {
    const actual = payload[key];
    if (Array.isArray(expected)) {
      if (!expected.includes(actual as never)) return false;
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}

async function resolveRuleRecipients(
  orgId: string,
  recipients: unknown,
  overrides: { userIds?: string[]; agentIds?: string[] },
): Promise<{ userIds: string[]; agentIds: string[] }> {
  const resolvedUsers = new Set<string>(overrides.userIds ?? []);
  const resolvedAgents = new Set<string>(overrides.agentIds ?? []);

  const cfg = (recipients ?? {}) as {
    userIds?: string[];
    agentIds?: string[];
    allUsers?: boolean;
    roles?: string[];
  };

  (cfg.userIds ?? []).forEach((id) => resolvedUsers.add(id));
  (cfg.agentIds ?? []).forEach((id) => resolvedAgents.add(id));

  if (cfg.allUsers || (cfg.roles && cfg.roles.length > 0)) {
    const db = getDatabase();
    const conditions: SQL[] = [eq(organisationMembers.organisationId, orgId)];
    if (cfg.roles && cfg.roles.length > 0) {
      conditions.push(inArray(organisationMembers.role, cfg.roles));
    }
    const rows = await db
      .select({ userId: organisationMembers.userId })
      .from(organisationMembers)
      .where(and(...conditions));
    rows.forEach((r) => resolvedUsers.add(r.userId));
  }

  return { userIds: [...resolvedUsers], agentIds: [...resolvedAgents] };
}

async function userAllowsChannel(
  userId: string,
  orgId: string,
  channel: Channel,
  eventType: string,
): Promise<boolean> {
  const db = getDatabase();
  const [pref] = await db
    .select({ enabled: notificationPreferences.enabled })
    .from(notificationPreferences)
    .where(
      and(
        eq(notificationPreferences.userId, userId),
        eq(notificationPreferences.organisationId, orgId),
        eq(notificationPreferences.channel, channel),
        eq(notificationPreferences.eventType, eventType),
      ),
    )
    .limit(1);
  return pref ? pref.enabled : true;
}

export async function emitEvent(input: EmitEventInput) {
  const db = getDatabase();

  const [event] = await db
    .insert(notificationEvents)
    .values({
      organisationId: input.organisationId,
      eventType: input.eventType,
      severity: input.severity ?? "info",
      source: input.source ?? null,
      payload: input.payload ?? {},
    })
    .returning();

  if (!event) throw new ApiError(500, "INTERNAL_ERROR", "Failed to persist event");

  const rules = (await db
    .select({
      id: notificationRoutingRules.id,
      eventType: notificationRoutingRules.eventType,
      channels: notificationRoutingRules.channels,
      conditions: notificationRoutingRules.conditions,
      recipients: notificationRoutingRules.recipients,
      enabled: notificationRoutingRules.enabled,
      priority: notificationRoutingRules.priority,
    })
    .from(notificationRoutingRules)
    .where(
      and(
        eq(notificationRoutingRules.organisationId, input.organisationId),
        eq(notificationRoutingRules.eventType, input.eventType),
        eq(notificationRoutingRules.enabled, true),
      ),
    )) as RoutingRuleRow[];

  const payload = (input.payload ?? {}) as Record<string, unknown>;
  const title = input.title ?? `${input.eventType}`;
  const body = input.body ?? null;
  const created: Array<typeof notifications.$inferSelect> = [];

  const matchedRules = rules.filter((r) =>
    matchesConditions(r.conditions as Record<string, unknown> | null, payload),
  );

  const fallbackRecipients = {
    userIds: input.recipientUserIds ?? [],
    agentIds: input.recipientAgentIds ?? [],
  };

  if (matchedRules.length === 0) {
    if (
      fallbackRecipients.userIds.length === 0 &&
      fallbackRecipients.agentIds.length === 0
    ) {
      return { event, notifications: created };
    }

    for (const userId of fallbackRecipients.userIds) {
      const [row] = await db
        .insert(notifications)
        .values({
          organisationId: input.organisationId,
          recipientUserId: userId,
          type: input.eventType,
          eventId: event.id,
          title,
          body,
          data: payload,
          channelsSent: ["in_app"],
        })
        .returning();
      if (row) {
        created.push(row);
        await broadcastNew(row);
      }
    }
    for (const agentId of fallbackRecipients.agentIds) {
      const [row] = await db
        .insert(notifications)
        .values({
          organisationId: input.organisationId,
          recipientAgentId: agentId,
          type: input.eventType,
          eventId: event.id,
          title,
          body,
          data: payload,
          channelsSent: ["in_app"],
        })
        .returning();
      if (row) {
        created.push(row);
        await broadcastNew(row);
      }
    }
    return { event, notifications: created };
  }

  for (const rule of matchedRules) {
    const channels = Array.isArray(rule.channels)
      ? (rule.channels as Channel[])
      : [];
    if (channels.length === 0) continue;

    const { userIds, agentIds } = await resolveRuleRecipients(
      input.organisationId,
      rule.recipients,
      fallbackRecipients,
    );

    for (const userId of userIds) {
      const allowed: Channel[] = [];
      for (const ch of channels) {
        if (await userAllowsChannel(userId, input.organisationId, ch, input.eventType)) {
          allowed.push(ch);
        }
      }
      if (allowed.length === 0) continue;
      const [row] = await db
        .insert(notifications)
        .values({
          organisationId: input.organisationId,
          recipientUserId: userId,
          type: input.eventType,
          eventId: event.id,
          title,
          body,
          data: payload,
          channelsSent: allowed,
        })
        .returning();
      if (row) {
        created.push(row);
        await broadcastNew(row);
      }
    }

    for (const agentId of agentIds) {
      const [row] = await db
        .insert(notifications)
        .values({
          organisationId: input.organisationId,
          recipientAgentId: agentId,
          type: input.eventType,
          eventId: event.id,
          title,
          body,
          data: payload,
          channelsSent: channels,
        })
        .returning();
      if (row) {
        created.push(row);
        await broadcastNew(row);
      }
    }
  }

  return { event, notifications: created };
}

export interface ListEventsFilters {
  organisationId: string;
  eventType?: string;
  severity?: string;
  page?: number;
  limit?: number;
}

export async function listEvents(filters: ListEventsFilters) {
  const db = getDatabase();
  const page = filters.page ?? 1;
  const limit = Math.min(filters.limit ?? 50, 200);
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [eq(notificationEvents.organisationId, filters.organisationId)];
  if (filters.eventType) conditions.push(eq(notificationEvents.eventType, filters.eventType));
  if (filters.severity) conditions.push(eq(notificationEvents.severity, filters.severity));

  const data = await db
    .select()
    .from(notificationEvents)
    .where(and(...conditions))
    .orderBy(desc(notificationEvents.createdAt))
    .limit(limit)
    .offset(offset);

  return { data, pagination: { page, limit } };
}

// ── Routing Rules ──────────────────────────────────────────

export interface CreateRoutingRuleInput {
  organisationId: string;
  eventType: string;
  name: string;
  description?: string;
  channels: Channel[];
  conditions?: Record<string, unknown>;
  recipients?: Record<string, unknown>;
  enabled?: boolean;
  priority?: string;
}

export async function createRoutingRule(input: CreateRoutingRuleInput) {
  const db = getDatabase();
  const [row] = await db
    .insert(notificationRoutingRules)
    .values({
      organisationId: input.organisationId,
      eventType: input.eventType,
      name: input.name,
      description: input.description ?? null,
      channels: input.channels,
      conditions: input.conditions ?? {},
      recipients: input.recipients ?? {},
      enabled: input.enabled ?? true,
      priority: input.priority ?? "medium",
    })
    .returning();
  return row!;
}

export async function updateRoutingRule(
  ruleId: string,
  orgId: string,
  updates: Partial<Omit<CreateRoutingRuleInput, "organisationId">>,
) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(notificationRoutingRules)
    .where(
      and(
        eq(notificationRoutingRules.id, ruleId),
        eq(notificationRoutingRules.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Routing rule not found");

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.eventType !== undefined) patch.eventType = updates.eventType;
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.description !== undefined) patch.description = updates.description;
  if (updates.channels !== undefined) patch.channels = updates.channels;
  if (updates.conditions !== undefined) patch.conditions = updates.conditions;
  if (updates.recipients !== undefined) patch.recipients = updates.recipients;
  if (updates.enabled !== undefined) patch.enabled = updates.enabled;
  if (updates.priority !== undefined) patch.priority = updates.priority;

  const [updated] = await db
    .update(notificationRoutingRules)
    .set(patch)
    .where(eq(notificationRoutingRules.id, ruleId))
    .returning();
  return updated!;
}

export async function deleteRoutingRule(ruleId: string, orgId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: notificationRoutingRules.id })
    .from(notificationRoutingRules)
    .where(
      and(
        eq(notificationRoutingRules.id, ruleId),
        eq(notificationRoutingRules.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Routing rule not found");
  await db
    .delete(notificationRoutingRules)
    .where(eq(notificationRoutingRules.id, ruleId));
}

export async function listRoutingRules(orgId: string, eventType?: string) {
  const db = getDatabase();
  const conditions: SQL[] = [eq(notificationRoutingRules.organisationId, orgId)];
  if (eventType) conditions.push(eq(notificationRoutingRules.eventType, eventType));
  return db
    .select()
    .from(notificationRoutingRules)
    .where(and(...conditions))
    .orderBy(notificationRoutingRules.eventType, notificationRoutingRules.name);
}

export async function getRoutingRule(ruleId: string, orgId: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(notificationRoutingRules)
    .where(
      and(
        eq(notificationRoutingRules.id, ruleId),
        eq(notificationRoutingRules.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!row) throw ApiError.notFound("NOT_FOUND", "Routing rule not found");
  return row;
}

// ── Preferences ────────────────────────────────────────────

export async function listPreferences(userId: string, orgId: string) {
  const db = getDatabase();
  return db
    .select()
    .from(notificationPreferences)
    .where(
      and(
        eq(notificationPreferences.userId, userId),
        eq(notificationPreferences.organisationId, orgId),
      ),
    )
    .orderBy(notificationPreferences.eventType, notificationPreferences.channel);
}

export interface UpsertPreferenceInput {
  userId: string;
  organisationId: string;
  channel: Channel;
  eventType: string;
  enabled: boolean;
}

export async function upsertPreference(input: UpsertPreferenceInput) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: notificationPreferences.id })
    .from(notificationPreferences)
    .where(
      and(
        eq(notificationPreferences.userId, input.userId),
        eq(notificationPreferences.organisationId, input.organisationId),
        eq(notificationPreferences.channel, input.channel),
        eq(notificationPreferences.eventType, input.eventType),
      ),
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(notificationPreferences)
      .set({ enabled: input.enabled })
      .where(eq(notificationPreferences.id, existing.id))
      .returning();
    return updated!;
  }

  const [row] = await db
    .insert(notificationPreferences)
    .values(input)
    .returning();
  return row!;
}

// ── Notifications (delivered) ──────────────────────────────

export interface ListNotificationsFilters {
  organisationId: string;
  userId?: string;
  agentId?: string;
  type?: string;
  unreadOnly?: boolean;
  includeArchived?: boolean;
  page?: number;
  limit?: number;
}

export async function listNotifications(filters: ListNotificationsFilters) {
  const db = getDatabase();
  const page = filters.page ?? 1;
  const limit = Math.min(filters.limit ?? 50, 200);
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [eq(notifications.organisationId, filters.organisationId)];
  if (filters.userId) conditions.push(eq(notifications.recipientUserId, filters.userId));
  if (filters.agentId) conditions.push(eq(notifications.recipientAgentId, filters.agentId));
  if (filters.type) conditions.push(eq(notifications.type, filters.type));
  if (filters.unreadOnly) conditions.push(isNull(notifications.readAt));
  if (!filters.includeArchived) conditions.push(isNull(notifications.archivedAt));

  const data = await db
    .select()
    .from(notifications)
    .where(and(...conditions))
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
    .offset(offset);

  const [countRow] = await db
    .select({ c: sql<number>`count(*)`.as("c") })
    .from(notifications)
    .where(and(...conditions));

  return { data, pagination: { page, limit, total: Number(countRow?.c ?? 0) } };
}

export async function markAsRead(notificationId: string, orgId: string, userId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Notification not found");
  if (existing.recipientUserId && existing.recipientUserId !== userId) {
    throw ApiError.forbidden("Cannot mark another recipient's notification as read");
  }

  if (existing.readAt) return existing;

  const [updated] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(eq(notifications.id, notificationId))
    .returning();

  emitReadToUser(userId, notificationId);
  const count = await unreadCountForUser(orgId, userId);
  emitUnreadCountToUser(userId, count);

  return updated!;
}

export async function markAsUnread(notificationId: string, orgId: string, userId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Notification not found");
  if (existing.recipientUserId && existing.recipientUserId !== userId) {
    throw ApiError.forbidden("Cannot mark another recipient's notification as unread");
  }

  if (!existing.readAt) return existing;

  const [updated] = await db
    .update(notifications)
    .set({ readAt: null })
    .where(eq(notifications.id, notificationId))
    .returning();

  emitUnreadToUser(userId, notificationId);
  const count = await unreadCountForUser(orgId, userId);
  emitUnreadCountToUser(userId, count);

  return updated!;
}

export async function archiveNotification(notificationId: string, orgId: string, userId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.organisationId, orgId),
      ),
    )
    .limit(1);
  if (!existing) throw ApiError.notFound("NOT_FOUND", "Notification not found");
  if (existing.recipientUserId && existing.recipientUserId !== userId) {
    throw ApiError.forbidden("Cannot archive another recipient's notification");
  }

  if (existing.archivedAt) return existing;

  const [updated] = await db
    .update(notifications)
    .set({ archivedAt: new Date() })
    .where(eq(notifications.id, notificationId))
    .returning();

  emitArchivedToUser(userId, notificationId);
  const count = await unreadCountForUser(orgId, userId);
  emitUnreadCountToUser(userId, count);

  return updated!;
}

export async function markAllAsRead(orgId: string, userId: string) {
  const db = getDatabase();
  const result = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.organisationId, orgId),
        eq(notifications.recipientUserId, userId),
        isNull(notifications.readAt),
      ),
    )
    .returning();

  emitAllReadToUser(userId);
  emitUnreadCountToUser(userId, 0);

  return { updated: result.length };
}

export async function getUnreadCount(orgId: string, userId: string) {
  const db = getDatabase();
  const [row] = await db
    .select({ c: sql<number>`count(*)`.as("c") })
    .from(notifications)
    .where(
      and(
        eq(notifications.organisationId, orgId),
        eq(notifications.recipientUserId, userId),
        isNull(notifications.readAt),
      ),
    );
  return { count: Number(row?.c ?? 0) };
}
