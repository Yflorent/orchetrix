import { eq } from "drizzle-orm";
import {
  getDatabase,
  missions,
  missionComments,
  auditLogs,
  knowledgeDocuments,
  knowledgeChunks,
} from "@orchestrix/db";
import { upsertSearchChunks, type SourceType } from "../services/search.js";
import { logger } from "../utils/logger.js";

const BATCH_SIZE = 50;

async function backfillMissions() {
  const db = getDatabase();
  let offset = 0;
  let total = 0;

  while (true) {
    const rows = await db
      .select()
      .from(missions)
      .orderBy(missions.createdAt)
      .limit(BATCH_SIZE)
      .offset(offset);

    if (rows.length === 0) break;

    const chunks = rows.map((m) => ({
      organisationId: m.organisationId,
      sourceType: "mission" as SourceType,
      sourceId: m.id,
      parentId: m.parentId ?? undefined,
      chunkIndex: 0,
      title: m.title,
      content: m.description ?? m.title,
      metadata: { status: m.status, priority: m.priority, identifier: m.identifier, assigneeAgentId: m.assigneeAgentId },
      sourceCreatedAt: m.createdAt ? new Date(m.createdAt) : undefined,
    }));

    await upsertSearchChunks(chunks);
    total += rows.length;
    offset += BATCH_SIZE;
    logger.info({ total, type: "mission" }, "[backfill] progress");
  }

  logger.info({ total, type: "mission" }, "[backfill] missions complete");
  return total;
}

async function backfillComments() {
  const db = getDatabase();
  let offset = 0;
  let total = 0;

  while (true) {
    const rows = await db
      .select()
      .from(missionComments)
      .orderBy(missionComments.createdAt)
      .limit(BATCH_SIZE)
      .offset(offset);

    if (rows.length === 0) break;

    const chunks = rows.map((c) => ({
      organisationId: "",
      sourceType: "comment" as SourceType,
      sourceId: c.id,
      parentId: c.missionId,
      chunkIndex: 0,
      title: "Comment on mission",
      content: c.body,
      metadata: { authorUserId: c.authorUserId, missionId: c.missionId },
      sourceCreatedAt: c.createdAt ? new Date(c.createdAt) : undefined,
    }));

    await upsertSearchChunks(chunks);
    total += rows.length;
    offset += BATCH_SIZE;
    logger.info({ total, type: "comment" }, "[backfill] progress");
  }

  logger.info({ total, type: "comment" }, "[backfill] comments complete");
  return total;
}

async function backfillAuditLogs() {
  const db = getDatabase();
  let offset = 0;
  let total = 0;

  while (true) {
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(auditLogs.createdAt)
      .limit(BATCH_SIZE)
      .offset(offset);

    if (rows.length === 0) break;

    const chunks = rows.map((a) => ({
      organisationId: a.organisationId,
      sourceType: "audit" as SourceType,
      sourceId: a.id,
      parentId: a.entityId ?? undefined,
      chunkIndex: 0,
      title: `${a.action} on ${a.entityType}`,
      content: JSON.stringify({ action: a.action, entityType: a.entityType, changes: a.changes, metadata: a.metadata }),
      metadata: { severity: a.severity, actorType: a.actorType, actorAgentId: a.actorAgentId, actorUserId: a.actorUserId, action: a.action },
      sourceCreatedAt: a.createdAt ? new Date(a.createdAt) : undefined,
    }));

    await upsertSearchChunks(chunks);
    total += rows.length;
    offset += BATCH_SIZE;
    logger.info({ total, type: "audit" }, "[backfill] progress");
  }

  logger.info({ total, type: "audit" }, "[backfill] audit logs complete");
  return total;
}

async function backfillDocuments() {
  const db = getDatabase();
  let offset = 0;
  let total = 0;

  while (true) {
    const docs = await db
      .select()
      .from(knowledgeDocuments)
      .orderBy(knowledgeDocuments.createdAt)
      .limit(BATCH_SIZE)
      .offset(offset);

    if (docs.length === 0) break;

    for (const doc of docs) {
      const chunks = await db
        .select()
        .from(knowledgeChunks)
        .where(eq(knowledgeChunks.documentId, doc.id))
        .orderBy(knowledgeChunks.chunkIndex);

      if (chunks.length > 0) {
        await upsertSearchChunks(
          chunks.map((c) => ({
            organisationId: doc.organisationId,
            sourceType: "document" as SourceType,
            sourceId: doc.id,
            chunkIndex: c.chunkIndex,
            title: doc.title,
            content: c.content,
            metadata: { sourceType: doc.sourceType, language: doc.language, status: doc.status },
            sourceCreatedAt: doc.createdAt ? new Date(doc.createdAt) : undefined,
          })),
        );
      }
    }

    total += docs.length;
    offset += BATCH_SIZE;
    logger.info({ total, type: "document" }, "[backfill] progress");
  }

  logger.info({ total, type: "document" }, "[backfill] documents complete");
  return total;
}

export async function runBackfill(): Promise<void> {
  logger.info("[backfill] starting search index backfill");

  const missionCount = await backfillMissions();
  const commentCount = await backfillComments();
  const auditCount = await backfillAuditLogs();
  const docCount = await backfillDocuments();

  logger.info(
    { missionCount, commentCount, auditCount, docCount },
    "[backfill] search index backfill complete",
  );
}
