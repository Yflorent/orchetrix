import { eq, and, desc, lt, isNull, or, ilike, type SQL } from "drizzle-orm";
import {
  getDatabase,
  agentConversations,
  agentConversationParticipants,
  agentMessages,
  agents,
  users,
} from "@orchestrix/db";
import type {
  MeshMessageType,
  ConversationStatus,
  ParticipantRole,
  MeshCitation,
  MeshMessagePayload,
} from "@orchestrix/shared";
import { AdapterFactory } from "../adapters/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("mesh");

// ── Serialization ──
// Drizzle returns pg timestamps as Date instances. The web client calls
// timeAgo(conversation.updatedAt) / new Date(msg.createdAt) expecting ISO
// strings, so we flatten every outbound date here.

type DateToIso<T> = T extends Date
  ? string
  : T extends Date | null
    ? string | null
    : T extends object
      ? { [K in keyof T]: DateToIso<T[K]> }
      : T;

function isoDate<T extends Date | null | undefined>(
  d: T,
): T extends Date ? string : T extends null ? null : T extends undefined ? undefined : never;
function isoDate(d: Date | null | undefined): string | null | undefined {
  if (d == null) return d;
  return d.toISOString();
}

function serializeConversation<T extends {
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
}>(row: T): DateToIso<T> {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: isoDate(row.archivedAt),
  } as DateToIso<T>;
}

function serializeParticipant<T extends {
  joinedAt: Date;
  leftAt: Date | null;
}>(row: T): DateToIso<T> {
  return {
    ...row,
    joinedAt: row.joinedAt.toISOString(),
    leftAt: isoDate(row.leftAt),
  } as DateToIso<T>;
}

function serializeMessage<T extends {
  createdAt: Date;
  updatedAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
}>(row: T): DateToIso<T> {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    editedAt: isoDate(row.editedAt),
    deletedAt: isoDate(row.deletedAt),
  } as DateToIso<T>;
}

// ── Conversations ──

export interface CreateConversationInput {
  organisationId: string;
  title: string;
  missionId?: string | null;
  createdByAgentId?: string | null;
  createdByUserId?: string | null;
  metadata?: Record<string, unknown>;
  participants: Array<{
    agentId?: string | null;
    userId?: string | null;
    role?: ParticipantRole;
  }>;
}

export async function createConversation(input: CreateConversationInput) {
  const db = getDatabase();

  const [conversation] = await db
    .insert(agentConversations)
    .values({
      organisationId: input.organisationId,
      title: input.title,
      missionId: input.missionId ?? null,
      createdByAgentId: input.createdByAgentId ?? null,
      createdByUserId: input.createdByUserId ?? null,
      metadata: input.metadata ?? {},
    })
    .returning();

  if (input.participants.length > 0) {
    await db.insert(agentConversationParticipants).values(
      input.participants.map((p) => ({
        conversationId: conversation!.id,
        agentId: p.agentId ?? null,
        userId: p.userId ?? null,
        role: p.role ?? "participant",
      })),
    );
  }

  const participants = await db
    .select()
    .from(agentConversationParticipants)
    .where(eq(agentConversationParticipants.conversationId, conversation!.id));

  return {
    ...serializeConversation(conversation!),
    participants: participants.map(serializeParticipant),
  };
}

export interface ListConversationsFilters {
  organisationId: string;
  status?: ConversationStatus;
  cursor?: string;
  limit?: number;
}

export async function listConversations(filters: ListConversationsFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 50, 200);

  const conditions: SQL[] = [
    eq(agentConversations.organisationId, filters.organisationId),
  ];

  if (filters.status) {
    conditions.push(eq(agentConversations.status, filters.status));
  }

  if (filters.cursor) {
    conditions.push(lt(agentConversations.createdAt, new Date(filters.cursor)));
  }

  const rows = await db
    .select()
    .from(agentConversations)
    .where(and(...conditions))
    .orderBy(desc(agentConversations.updatedAt))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const items = rows.slice(0, pageSize);
  const nextCursor = hasMore
    ? items[items.length - 1]!.createdAt.toISOString()
    : null;

  return {
    items: items.map(serializeConversation),
    nextCursor,
  };
}

export async function getConversation(conversationId: string) {
  const db = getDatabase();

  const [conversation] = await db
    .select()
    .from(agentConversations)
    .where(eq(agentConversations.id, conversationId))
    .limit(1);

  if (!conversation) return null;

  const participants = await db
    .select()
    .from(agentConversationParticipants)
    .where(
      and(
        eq(agentConversationParticipants.conversationId, conversationId),
        isNull(agentConversationParticipants.leftAt),
      ),
    );

  return {
    ...serializeConversation(conversation),
    participants: participants.map(serializeParticipant),
  };
}

export interface UpdateConversationInput {
  title?: string;
  status?: ConversationStatus;
  metadata?: Record<string, unknown>;
}

export async function updateConversation(
  conversationId: string,
  input: UpdateConversationInput,
) {
  const db = getDatabase();
  const values: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (input.title !== undefined) values.title = input.title;
  if (input.status !== undefined) {
    values.status = input.status;
    if (input.status === "archived") values.archivedAt = new Date();
  }
  if (input.metadata !== undefined) values.metadata = input.metadata;

  const [updated] = await db
    .update(agentConversations)
    .set(values)
    .where(eq(agentConversations.id, conversationId))
    .returning();

  return updated ? serializeConversation(updated) : null;
}

/**
 * True when the user is currently joined to the conversation (no leftAt).
 * Used by mesh socket handlers to reject mesh:send from non-participants so
 * knowing a conversationId doesn't grant write access.
 */
export async function isConversationParticipant(
  conversationId: string,
  userId: string,
): Promise<boolean> {
  const db = getDatabase();
  const [row] = await db
    .select({ id: agentConversationParticipants.id })
    .from(agentConversationParticipants)
    .where(
      and(
        eq(agentConversationParticipants.conversationId, conversationId),
        eq(agentConversationParticipants.userId, userId),
        isNull(agentConversationParticipants.leftAt),
      ),
    )
    .limit(1);
  return !!row;
}

// ── Participants ──

export interface AddParticipantInput {
  conversationId: string;
  agentId?: string | null;
  userId?: string | null;
  role?: ParticipantRole;
}

export async function addParticipant(input: AddParticipantInput) {
  const db = getDatabase();

  const [participant] = await db
    .insert(agentConversationParticipants)
    .values({
      conversationId: input.conversationId,
      agentId: input.agentId ?? null,
      userId: input.userId ?? null,
      role: input.role ?? "participant",
    })
    .returning();

  return serializeParticipant(participant!);
}

export async function removeParticipant(participantId: string) {
  const db = getDatabase();

  const [updated] = await db
    .update(agentConversationParticipants)
    .set({ leftAt: new Date() })
    .where(eq(agentConversationParticipants.id, participantId))
    .returning();

  return updated ? serializeParticipant(updated) : null;
}

// ── Messages ──

export interface SendMessageInput {
  conversationId: string;
  authorAgentId?: string | null;
  authorUserId?: string | null;
  messageType: MeshMessageType;
  body: string;
  citations?: MeshCitation[];
  parentId?: string | null;
  metadata?: Record<string, unknown>;
}

// Regex tolerates accented letters and - _ . inside the slug portion so names
// like "lead-eng" or "déborah" resolve. Case-insensitive lookup happens later.
const MENTION_REGEX = /@([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ0-9_.-]*)/g;

function parseMentions(body: string): string[] {
  const matches = new Set<string>();
  for (const m of body.matchAll(MENTION_REGEX)) {
    matches.add(m[1]!);
  }
  return Array.from(matches);
}

export async function sendMessage(input: SendMessageInput) {
  const db = getDatabase();

  const [message] = await db
    .insert(agentMessages)
    .values({
      conversationId: input.conversationId,
      authorAgentId: input.authorAgentId ?? null,
      authorUserId: input.authorUserId ?? null,
      messageType: input.messageType,
      body: input.body,
      citations: input.citations ?? [],
      parentId: input.parentId ?? null,
      metadata: input.metadata ?? {},
    })
    .returning();

  await db
    .update(agentConversations)
    .set({ updatedAt: new Date() })
    .where(eq(agentConversations.id, input.conversationId));

  // Fire-and-forget: scan body for @mentions and let any matching agents
  // auto-reply. Human-authored messages only; skip when the message itself
  // came from an agent to avoid ping-pong loops.
  if (!input.authorAgentId) {
    const mentions = parseMentions(input.body);
    if (mentions.length > 0) {
      setImmediate(() => {
        void dispatchMentions(
          input.conversationId,
          mentions,
          input.body,
          message!.id,
        );
      });
    }
  }

  return serializeMessage(message!);
}

/**
 * Resolve each @mention against the conversation's org, and let each matching
 * agent produce one reply. Errors are logged, never thrown — this runs after
 * the user's POST has already returned 201.
 */
async function dispatchMentions(
  conversationId: string,
  mentions: string[],
  prompt: string,
  parentMessageId: string,
): Promise<void> {
  const db = getDatabase();

  const [conv] = await db
    .select({ organisationId: agentConversations.organisationId })
    .from(agentConversations)
    .where(eq(agentConversations.id, conversationId))
    .limit(1);
  if (!conv) return;

  for (const mention of mentions) {
    try {
      const pattern = `%${mention}%`;
      const [agent] = await db
        .select()
        .from(agents)
        .where(
          and(
            eq(agents.organisationId, conv.organisationId),
            or(
              ilike(agents.name, pattern),
              ilike(agents.role, pattern),
            ),
          ),
        )
        .limit(1);
      if (!agent) {
        log.debug({ mention, conversationId }, "mesh mention didn't resolve to an agent");
        continue;
      }

      const adapter = AdapterFactory.create(
        agent.adapterType,
        (agent.adapterConfig as Record<string, unknown>) ?? {},
      );
      await adapter.connect();
      let replyBody: string;
      try {
        const result = await adapter.execute({
          runId: parentMessageId,
          agentId: agent.id,
          organisationId: conv.organisationId,
          prompt,
          trigger: "mention",
          apiEndpoint: "",
          apiToken: "",
          environment: {},
          simulation: true,
        });
        replyBody = result.output ?? `(@${mention} acknowledged)`;
      } finally {
        await adapter.disconnect();
      }

      await db.insert(agentMessages).values({
        conversationId,
        authorAgentId: agent.id,
        authorUserId: null,
        messageType: "response",
        body: replyBody,
        citations: [],
        parentId: parentMessageId,
        metadata: { autoReply: true, triggeredBy: mention },
      });
      await db
        .update(agentConversations)
        .set({ updatedAt: new Date() })
        .where(eq(agentConversations.id, conversationId));
    } catch (err) {
      log.error({ err, mention, conversationId }, "failed to dispatch mention");
    }
  }
}

export interface ListMessagesFilters {
  conversationId: string;
  cursor?: string;
  limit?: number;
}

export async function listMessages(
  filters: ListMessagesFilters,
): Promise<{ items: MeshMessagePayload[]; nextCursor: string | null }> {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 50, 200);

  const conditions: SQL[] = [
    eq(agentMessages.conversationId, filters.conversationId),
    isNull(agentMessages.deletedAt),
  ];

  if (filters.cursor) {
    conditions.push(lt(agentMessages.createdAt, new Date(filters.cursor)));
  }

  const rows = await db
    .select({
      message: agentMessages,
      agentName: agents.name,
      userName: users.name,
    })
    .from(agentMessages)
    .leftJoin(agents, eq(agentMessages.authorAgentId, agents.id))
    .leftJoin(users, eq(agentMessages.authorUserId, users.id))
    .where(and(...conditions))
    .orderBy(desc(agentMessages.createdAt))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const items: MeshMessagePayload[] = rows.slice(0, pageSize).map((r) => ({
    id: r.message.id,
    conversationId: r.message.conversationId,
    messageType: r.message.messageType as MeshMessageType,
    authorAgentId: r.message.authorAgentId,
    authorUserId: r.message.authorUserId,
    authorName: r.agentName ?? r.userName ?? "Unknown",
    authorKind: r.message.authorAgentId ? "agent" : "human",
    body: r.message.body,
    citations: (r.message.citations ?? []) as MeshCitation[],
    parentId: r.message.parentId,
    metadata: (r.message.metadata ?? {}) as Record<string, unknown>,
    createdAt: r.message.createdAt.toISOString(),
  }));

  const nextCursor = hasMore && items.length > 0
    ? items[items.length - 1]!.createdAt
    : null;

  return { items, nextCursor };
}

export async function editMessage(
  messageId: string,
  body: string,
) {
  const db = getDatabase();

  const [updated] = await db
    .update(agentMessages)
    .set({ body, editedAt: new Date(), updatedAt: new Date() })
    .where(eq(agentMessages.id, messageId))
    .returning();

  return updated ? serializeMessage(updated) : null;
}

export async function deleteMessage(messageId: string) {
  const db = getDatabase();

  const [updated] = await db
    .update(agentMessages)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(agentMessages.id, messageId))
    .returning();

  return updated ? serializeMessage(updated) : null;
}
