import * as Y from "yjs";
import { eq, and, gt, asc, desc, lt, type SQL } from "drizzle-orm";
import {
  getDatabase,
  missionCollabSnapshots,
  missionCollabUpdates,
  missionChatMessages,
  missionCollabChanges,
} from "@orchestrix/db";

export async function loadDoc(missionId: string): Promise<{ doc: Y.Doc; version: number }> {
  const db = getDatabase();
  const doc = new Y.Doc();

  const [snapshot] = await db
    .select()
    .from(missionCollabSnapshots)
    .where(eq(missionCollabSnapshots.missionId, missionId))
    .orderBy(desc(missionCollabSnapshots.version))
    .limit(1);

  let version = 0;
  let afterDate: Date | null = null;

  if (snapshot) {
    Y.applyUpdate(doc, snapshot.state);
    version = snapshot.version;
    afterDate = snapshot.createdAt;
  }

  const conditions: SQL[] = [eq(missionCollabUpdates.missionId, missionId)];
  if (afterDate) {
    conditions.push(gt(missionCollabUpdates.createdAt, afterDate));
  }

  const updates = await db
    .select()
    .from(missionCollabUpdates)
    .where(and(...conditions))
    .orderBy(asc(missionCollabUpdates.createdAt));

  for (const row of updates) {
    Y.applyUpdate(doc, row.update);
    version++;
  }

  return { doc, version };
}

export async function persistUpdate(
  missionId: string,
  update: Uint8Array,
  clientId: string,
): Promise<void> {
  const db = getDatabase();
  await db.insert(missionCollabUpdates).values({
    missionId,
    clientId,
    update: Buffer.from(update),
  });
}

export async function compactSnapshot(missionId: string): Promise<{ version: number }> {
  const db = getDatabase();
  const { doc, version } = await loadDoc(missionId);
  const state = Buffer.from(Y.encodeStateAsUpdate(doc));

  const [row] = await db
    .insert(missionCollabSnapshots)
    .values({ missionId, state, version })
    .returning();

  await db
    .delete(missionCollabUpdates)
    .where(
      and(
        eq(missionCollabUpdates.missionId, missionId),
        lt(missionCollabUpdates.createdAt, row!.createdAt),
      ),
    );

  doc.destroy();
  return { version };
}

export interface ChangeEntryInput {
  missionId: string;
  clientId: string;
  authorUserId?: string | null;
  authorAgentId?: string | null;
  authorName: string;
  authorColor: string;
  authorKind: "human" | "agent";
  changeType: "insert" | "delete" | "format";
  contentPreview?: string | null;
}

export async function recordChange(input: ChangeEntryInput) {
  const db = getDatabase();
  const [row] = await db
    .insert(missionCollabChanges)
    .values({
      missionId: input.missionId,
      clientId: input.clientId,
      authorUserId: input.authorUserId ?? null,
      authorAgentId: input.authorAgentId ?? null,
      authorName: input.authorName,
      authorColor: input.authorColor,
      authorKind: input.authorKind,
      changeType: input.changeType,
      contentPreview: input.contentPreview ?? null,
    })
    .returning();
  return row!;
}

export interface ChangeQueryFilters {
  missionId: string;
  cursor?: string;
  limit?: number;
}

export async function queryChanges(filters: ChangeQueryFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 50, 200);

  const conditions: SQL[] = [eq(missionCollabChanges.missionId, filters.missionId)];
  if (filters.cursor) {
    conditions.push(lt(missionCollabChanges.createdAt, new Date(filters.cursor)));
  }

  const rows = await db
    .select()
    .from(missionCollabChanges)
    .where(and(...conditions))
    .orderBy(desc(missionCollabChanges.createdAt))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const items = rows.slice(0, pageSize);
  const nextCursor = hasMore ? items[items.length - 1]!.createdAt.toISOString() : null;

  return { items, nextCursor };
}

export interface ChatMessageInput {
  missionId: string;
  authorUserId?: string | null;
  authorAgentId?: string | null;
  body: string;
}

export async function postChatMessage(input: ChatMessageInput) {
  const db = getDatabase();
  const [row] = await db
    .insert(missionChatMessages)
    .values({
      missionId: input.missionId,
      authorUserId: input.authorUserId ?? null,
      authorAgentId: input.authorAgentId ?? null,
      body: input.body,
    })
    .returning();
  return row!;
}

export interface ChatQueryFilters {
  missionId: string;
  cursor?: string;
  limit?: number;
}

export async function queryChatMessages(filters: ChatQueryFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 50, 200);

  const conditions: SQL[] = [eq(missionChatMessages.missionId, filters.missionId)];
  if (filters.cursor) {
    conditions.push(lt(missionChatMessages.createdAt, new Date(filters.cursor)));
  }

  const rows = await db
    .select()
    .from(missionChatMessages)
    .where(and(...conditions))
    .orderBy(desc(missionChatMessages.createdAt))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const items = rows.slice(0, pageSize);
  const nextCursor = hasMore ? items[items.length - 1]!.createdAt.toISOString() : null;

  return { items, nextCursor };
}
