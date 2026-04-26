import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, or, ilike, count, desc, asc, isNotNull, isNull, lt, inArray, sql } from "drizzle-orm";
import {
  getDatabase,
  missions,
  missionComments,
  missionCommentEdits,
  missionCommentReactions,
  missionCommentMentions,
  missionSequences,
  missionLabels,
  labels,
  missionDependencies,
  agents,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { requirePermission } from "../../middleware/permission.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  extractMentions,
  resolveMentions,
  replaceMentions,
  notifyMentions,
  getAuthorName,
  getCommentAuthorNames,
  searchMentionables,
} from "../../services/comments.js";
import {
  emitCommentNew,
  emitCommentUpdate,
  emitCommentDelete,
  emitCommentReaction,
  emitMissionUpdate,
} from "../../realtime/socket-server.js";
import { indexEntityForSearch } from "../../services/search-indexing.js";
import { triggerPulse } from "../../services/pulse.js";
import { createLogger } from "../../utils/logger.js";

const autoTriggerLog = createLogger("missions:auto-trigger");

const LOCK_TIMEOUT_MINUTES = 30;

/**
 * Fire-and-forget pulse trigger when a mission is assigned to an agent whose
 * pulseConfig.autoTriggerOnAssign is true. Silent on failure — the mission
 * create/update is the source of truth, the pulse is best-effort.
 */
async function maybeAutoTriggerPulse(params: {
  agentId: string | null;
  organisationId: string;
  missionId: string;
}): Promise<void> {
  if (!params.agentId) return;
  const db = getDatabase();
  const [agent] = await db
    .select({ pulseConfig: agents.pulseConfig })
    .from(agents)
    .where(eq(agents.id, params.agentId))
    .limit(1);
  if (!agent) return;
  const cfg = agent.pulseConfig as { autoTriggerOnAssign?: boolean } | null;
  if (!cfg?.autoTriggerOnAssign) return;

  triggerPulse({
    agentId: params.agentId,
    organisationId: params.organisationId,
    trigger: "event",
    missionId: params.missionId,
    metadata: { source: "mission.assigned" },
  }).catch((err) => {
    autoTriggerLog.warn(
      { err, agentId: params.agentId, missionId: params.missionId },
      "auto-trigger pulse failed",
    );
  });
}

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const missionIdParams = z.object({
  id: z.string().uuid(),
});

const orgScopedParams = z.object({
  orgId: z.string().uuid(),
});

const createMissionSchema = z.object({
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
  status: z
    .enum(["backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled"])
    .default("todo"),
  assigneeAgentId: z.string().uuid().optional(),
  parentId: z.string().uuid().optional(),
  objectifId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  dueDate: z.string().optional(),
});

const updateMissionSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  description: z.string().optional(),
  priority: z.enum(["critical", "high", "medium", "low"]).optional(),
  status: z
    .enum(["backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled"])
    .optional(),
  assigneeAgentId: z.string().uuid().nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
  objectifId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  expectedUpdatedAt: z.string().optional(),
});

const listMissionsQuery = z.object({
  status: z.string().optional(),
  assigneeAgentId: z.string().uuid().optional(),
  priority: z.string().optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const checkoutSchema = z.object({
  agentId: z.string().uuid(),
  runId: z.string().uuid().optional(),
  expectedStatuses: z
    .array(z.enum(["backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled"]))
    .optional()
    .default(["todo", "backlog", "blocked"]),
});

const releaseSchema = z.object({
  agentId: z.string().uuid(),
});

const createCommentSchema = z.object({
  body: z.string().min(1),
  parentId: z.string().uuid().optional(),
});

const updateCommentSchema = z.object({
  body: z.string().min(1),
});

const listCommentsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  includeDeleted: z.coerce.boolean().default(false),
});

const commentIdParams = z.object({
  id: z.string().uuid(),
  commentId: z.string().uuid(),
});

const EMOJI_MAX = 32;
const reactionSchema = z.object({
  emoji: z.string().min(1).max(EMOJI_MAX),
});

const mentionableQuery = z.object({
  q: z.string().optional().default(""),
  limit: z.coerce.number().int().min(1).max(25).default(10),
});

router.use(authenticate);

// POST /organisations/:orgId/missions - Create mission
router.post(
  "/organisations/:orgId/missions",
  validate({ params: orgScopedParams, body: createMissionSchema }),
  tenantContext,
  requirePermission("missions", "create"),
  auditWrite("mission"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { title, description, priority, status, assigneeAgentId, parentId, objectifId, projectId, dueDate } = req.body;
    const db = getDatabase();

    const mission = await db.transaction(async (tx) => {
      const [existingSeq] = await tx
        .select()
        .from(missionSequences)
        .where(eq(missionSequences.organisationId, orgId))
        .for("update")
        .limit(1);

      let prefix: string;
      let nextNumber: number;

      if (existingSeq) {
        nextNumber = existingSeq.lastNumber + 1;
        prefix = existingSeq.prefix;
        await tx
          .update(missionSequences)
          .set({ lastNumber: nextNumber })
          .where(eq(missionSequences.organisationId, orgId));
      } else {
        nextNumber = 1;
        prefix = "ORC";
        await tx
          .insert(missionSequences)
          .values({ organisationId: orgId, prefix: "ORC", lastNumber: 1 });
      }

      const identifier = `${prefix}-${nextNumber}`;

      const [created] = await tx
        .insert(missions)
        .values({
          organisationId: orgId,
          identifier,
          missionNumber: nextNumber,
          title,
          description: description ?? null,
          priority,
          status,
          assigneeAgentId: assigneeAgentId ?? null,
          parentId: parentId ?? null,
          objectifId: objectifId ?? null,
          projectId: projectId ?? null,
          dueDate: dueDate ?? null,
        })
        .returning();

      return created!;
    });

    indexEntityForSearch(orgId, "mission", mission.id, mission.title, mission.description ?? "", {
      parentId: mission.parentId,
      metadata: { status: mission.status, priority: mission.priority, identifier: mission.identifier, assigneeAgentId: mission.assigneeAgentId },
      sourceCreatedAt: mission.createdAt ? new Date(mission.createdAt) : null,
    }).catch(() => {});

    void maybeAutoTriggerPulse({
      agentId: mission.assigneeAgentId,
      organisationId: orgId,
      missionId: mission.id,
    });

    emitMissionUpdate(orgId, {
      missionId: mission.id,
      organisationId: orgId,
      status: mission.status ?? undefined,
      assigneeAgentId: mission.assigneeAgentId,
    });

    res.status(201).json(mission);
  },
);

// GET /organisations/:orgId/missions - List missions
router.get(
  "/organisations/:orgId/missions",
  validate({ params: orgScopedParams, query: listMissionsQuery }),
  tenantContext,
  requirePermission("missions", "read"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { status, assigneeAgentId, priority, q, page, limit } = listMissionsQuery.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;

    const conditions = [eq(missions.organisationId, orgId)];

    if (status) {
      const statuses = status.split(",");
      if (statuses.length === 1) {
        conditions.push(eq(missions.status, statuses[0]!));
      } else {
        conditions.push(or(...statuses.map((s) => eq(missions.status, s)))!);
      }
    }

    if (assigneeAgentId) {
      conditions.push(eq(missions.assigneeAgentId, assigneeAgentId));
    }

    if (priority) {
      conditions.push(eq(missions.priority, priority));
    }

    if (q) {
      conditions.push(
        or(
          ilike(missions.title, `%${q}%`),
          ilike(missions.identifier, `%${q}%`),
        )!,
      );
    }

    const where = and(...conditions);

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(missions)
        .where(where)
        .orderBy(desc(missions.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(missions).where(where),
    ]);

    const total = countResult[0]?.total ?? 0;

    res.json({
      data: items.map((m) => ({ ...m, isLocked: !!m.lockedBy, labels: [] })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  },
);

// POST /missions/expire-locks - Cron endpoint to expire stale locks
router.post(
  "/missions/expire-locks",
  auditWrite("mission", "expire_locks"),
  async (_req: Request, res: Response) => {
    const db = getDatabase();
    const cutoff = new Date(Date.now() - LOCK_TIMEOUT_MINUTES * 60 * 1000);

    const expired = await db
      .update(missions)
      .set({
        lockedBy: null,
        lockedAt: null,
        checkoutRunId: null,
        updatedAt: new Date(),
      })
      .where(
        and(isNotNull(missions.lockedBy), lt(missions.lockedAt, cutoff)),
      )
      .returning();

    res.json({ expired: expired.length, ids: expired.map((e) => e.id) });
  },
);

// GET /missions/:id - Get mission by ID
router.get(
  "/missions/:id",
  validate({ params: missionIdParams }),
  requirePermission("missions", "read"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [mission] = await db
      .select()
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!mission) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }

    const queries: [
      Promise<{ id: string; name: string; color: string }[]>,
      Promise<{ total: number }[]>,
      Promise<{ total: number }[]>,
      Promise<{ id: string; name: string }[] | null>,
    ] = [
      db
        .select({ id: labels.id, name: labels.name, color: labels.color })
        .from(missionLabels)
        .innerJoin(labels, eq(missionLabels.labelId, labels.id))
        .where(eq(missionLabels.missionId, id)),
      db
        .select({ total: count() })
        .from(missionDependencies)
        .where(eq(missionDependencies.missionId, id)),
      db
        .select({ total: count() })
        .from(missionComments)
        .where(eq(missionComments.missionId, id)),
      mission.lockedBy
        ? db
            .select({ id: agents.id, name: agents.name })
            .from(agents)
            .where(eq(agents.id, mission.lockedBy))
            .limit(1)
        : Promise.resolve(null),
    ];

    const [labelRows, depsCount, commentsCount, lockedByResult] = await Promise.all(queries);

    res.json({
      ...mission,
      isLocked: !!mission.lockedBy,
      lockedByAgent: lockedByResult?.[0] ?? null,
      labels: labelRows,
      dependenciesCount: depsCount[0]?.total ?? 0,
      commentsCount: commentsCount[0]?.total ?? 0,
    });
  },
);

// PATCH /missions/:id - Update mission
router.patch(
  "/missions/:id",
  validate({ params: missionIdParams, body: updateMissionSchema }),
  requirePermission("missions", "write"),
  auditWrite("mission"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [existing] = await db
      .select()
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }

    const { title, description, priority, status, assigneeAgentId, parentId, objectifId, projectId, dueDate, expectedUpdatedAt } = req.body;

    if (expectedUpdatedAt) {
      const expected = new Date(expectedUpdatedAt).getTime();
      const actual = new Date(existing.updatedAt).getTime();
      if (expected !== actual) {
        throw ApiError.conflict(
          "MISSION_STALE_UPDATE",
          "Mission was modified since your last read. Refresh and retry.",
        );
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description;
    if (priority !== undefined) updates.priority = priority;
    if (assigneeAgentId !== undefined) updates.assigneeAgentId = assigneeAgentId;
    if (parentId !== undefined) updates.parentId = parentId;
    if (objectifId !== undefined) updates.objectifId = objectifId;
    if (projectId !== undefined) updates.projectId = projectId;
    if (dueDate !== undefined) updates.dueDate = dueDate;

    if (status !== undefined) {
      updates.status = status;
      if (status === "in_progress" && !existing.startedAt) {
        updates.startedAt = new Date();
      }
      if (status === "done" || status === "cancelled") {
        updates.completedAt = new Date();
      }
    }

    const [updated] = await db
      .update(missions)
      .set(updates)
      .where(eq(missions.id, id))
      .returning();

    if (updated && (title !== undefined || description !== undefined)) {
      indexEntityForSearch(existing.organisationId, "mission", id, updated.title, updated.description ?? "", {
        parentId: updated.parentId,
        metadata: { status: updated.status, priority: updated.priority, identifier: updated.identifier, assigneeAgentId: updated.assigneeAgentId },
        sourceCreatedAt: updated.createdAt ? new Date(updated.createdAt) : null,
      }).catch(() => {});
    }

    // Auto-trigger when assignee just changed to a new agent.
    if (
      updated &&
      assigneeAgentId !== undefined &&
      assigneeAgentId &&
      assigneeAgentId !== existing.assigneeAgentId
    ) {
      void maybeAutoTriggerPulse({
        agentId: assigneeAgentId,
        organisationId: updated.organisationId,
        missionId: updated.id,
      });
    }

    if (updated) {
      emitMissionUpdate(updated.organisationId, {
        missionId: updated.id,
        organisationId: updated.organisationId,
        status: updated.status ?? undefined,
        assigneeAgentId: updated.assigneeAgentId,
      });
    }

    res.json(updated);
  },
);

// POST /missions/:id/run — Manually trigger a pulse on the mission's assignee
router.post(
  "/missions/:id/run",
  validate({ params: missionIdParams }),
  requirePermission("missions", "write"),
  auditWrite("mission", "run"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;

    const [mission] = await db
      .select()
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!mission) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }
    if (!mission.assigneeAgentId) {
      throw ApiError.badRequest(
        "VALIDATION_ERROR",
        "Mission has no assignee — assign an agent before running",
      );
    }

    const pulse = await triggerPulse({
      agentId: mission.assigneeAgentId,
      organisationId: mission.organisationId,
      trigger: "manual",
      missionId: mission.id,
      metadata: { source: "mission.run" },
    });

    res.status(202).json({ pulse });
  },
);

// POST /missions/:id/checkout - Atomic lock mission for an agent
router.post(
  "/missions/:id/checkout",
  validate({ params: missionIdParams, body: checkoutSchema }),
  auditWrite("mission", "checkout"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { agentId, runId, expectedStatuses } = req.body;

    const result = await db.transaction(async (tx) => {
      const [mission] = await tx
        .select()
        .from(missions)
        .where(eq(missions.id, id))
        .for("update")
        .limit(1);

      if (!mission) {
        throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
      }

      if (mission.lockedBy && mission.lockedBy !== agentId) {
        const lockExpired =
          mission.lockedAt &&
          Date.now() - new Date(mission.lockedAt).getTime() >
            LOCK_TIMEOUT_MINUTES * 60 * 1000;

        if (!lockExpired) {
          throw ApiError.conflict(
            "MISSION_LOCKED",
            `Mission is locked by agent ${mission.lockedBy}`,
          );
        }
      }

      const now = new Date();

      if (mission.lockedBy === agentId) {
        const [refreshed] = await tx
          .update(missions)
          .set({
            lockedAt: now,
            checkoutRunId: runId ?? mission.checkoutRunId,
            updatedAt: now,
          })
          .where(eq(missions.id, id))
          .returning();
        return refreshed!;
      }

      const newStatus = expectedStatuses.includes(mission.status)
        ? "in_progress"
        : mission.status;

      const [locked] = await tx
        .update(missions)
        .set({
          lockedBy: agentId,
          lockedAt: now,
          checkoutRunId: runId ?? null,
          status: newStatus,
          startedAt:
            mission.status !== "in_progress" && newStatus === "in_progress"
              ? now
              : mission.startedAt,
          updatedAt: now,
        })
        .where(eq(missions.id, id))
        .returning();

      return locked!;
    });

    res.json(result);
  },
);

// POST /missions/:id/release - Atomic unlock mission (lock holder only)
router.post(
  "/missions/:id/release",
  validate({ params: missionIdParams, body: releaseSchema }),
  auditWrite("mission", "release"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { agentId } = req.body;

    const result = await db.transaction(async (tx) => {
      const [mission] = await tx
        .select()
        .from(missions)
        .where(eq(missions.id, id))
        .for("update")
        .limit(1);

      if (!mission) {
        throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
      }

      if (!mission.lockedBy) {
        return mission;
      }

      if (mission.lockedBy !== agentId) {
        throw ApiError.conflict(
          "MISSION_LOCKED",
          "Only the lock holder can release the mission",
        );
      }

      const now = new Date();
      const [released] = await tx
        .update(missions)
        .set({
          lockedBy: null,
          lockedAt: null,
          checkoutRunId: null,
          updatedAt: now,
        })
        .where(eq(missions.id, id))
        .returning();

      return released!;
    });

    res.json(result);
  },
);


// GET /missions/:id/comments - List comments with reactions + mentions
router.get(
  "/missions/:id/comments",
  validate({ params: missionIdParams, query: listCommentsQuery }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { page, limit, includeDeleted } = listCommentsQuery.parse(req.query);
    const offset = (page - 1) * limit;

    const [mission] = await db
      .select({ id: missions.id })
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!mission) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }

    const conditions = [eq(missionComments.missionId, id)];
    if (!includeDeleted) conditions.push(isNull(missionComments.deletedAt));
    const where = and(...conditions);

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(missionComments)
        .where(where)
        .orderBy(asc(missionComments.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(missionComments).where(where),
    ]);

    const total = countResult[0]?.total ?? 0;
    const commentIds = items.map((c) => c.id);

    const [reactionRows, mentionRows] = commentIds.length
      ? await Promise.all([
          db
            .select()
            .from(missionCommentReactions)
            .where(inArray(missionCommentReactions.commentId, commentIds)),
          db
            .select()
            .from(missionCommentMentions)
            .where(inArray(missionCommentMentions.commentId, commentIds)),
        ])
      : [[] as (typeof missionCommentReactions.$inferSelect)[], [] as (typeof missionCommentMentions.$inferSelect)[]];

    const userIds = new Set<string>();
    const agentIds = new Set<string>();
    for (const c of items) {
      if (c.authorUserId) userIds.add(c.authorUserId);
      if (c.authorAgentId) agentIds.add(c.authorAgentId);
    }
    for (const m of mentionRows) {
      if (m.mentionedUserId) userIds.add(m.mentionedUserId);
      if (m.mentionedAgentId) agentIds.add(m.mentionedAgentId);
    }
    for (const r of reactionRows) {
      if (r.reactorUserId) userIds.add(r.reactorUserId);
      if (r.reactorAgentId) agentIds.add(r.reactorAgentId);
    }

    const { users: userMap, agents: agentMap } = await getCommentAuthorNames(
      [...userIds],
      [...agentIds],
    );

    const viewerId = req.user?.sub;

    const reactionsByComment = new Map<string, Record<string, { count: number; reacted: boolean; users: { id: string; name: string }[] }>>();
    for (const r of reactionRows) {
      const byEmoji = reactionsByComment.get(r.commentId) ?? {};
      const key = r.emoji;
      const entry = byEmoji[key] ?? { count: 0, reacted: false, users: [] };
      entry.count += 1;
      if (r.reactorUserId && r.reactorUserId === viewerId) entry.reacted = true;
      if (r.reactorUserId) {
        entry.users.push({ id: r.reactorUserId, name: userMap.get(r.reactorUserId) ?? "User" });
      } else if (r.reactorAgentId) {
        const a = agentMap.get(r.reactorAgentId);
        entry.users.push({ id: r.reactorAgentId, name: a?.name ?? "Agent" });
      }
      byEmoji[key] = entry;
      reactionsByComment.set(r.commentId, byEmoji);
    }

    const mentionsByComment = new Map<string, { userId: string | null; agentId: string | null; name: string }[]>();
    for (const m of mentionRows) {
      const arr = mentionsByComment.get(m.commentId) ?? [];
      if (m.mentionedUserId) {
        arr.push({ userId: m.mentionedUserId, agentId: null, name: userMap.get(m.mentionedUserId) ?? "User" });
      } else if (m.mentionedAgentId) {
        const a = agentMap.get(m.mentionedAgentId);
        arr.push({ userId: null, agentId: m.mentionedAgentId, name: a?.name ?? "Agent" });
      }
      mentionsByComment.set(m.commentId, arr);
    }

    const data = items.map((c) => {
      const authorName = c.authorUserId
        ? userMap.get(c.authorUserId) ?? "Utilisateur"
        : c.authorAgentId
          ? agentMap.get(c.authorAgentId)?.name ?? "Agent"
          : "Inconnu";
      return {
        id: c.id,
        missionId: c.missionId,
        body: c.deletedAt ? "" : c.body,
        parentId: c.parentId,
        authorUserId: c.authorUserId,
        authorAgentId: c.authorAgentId,
        authorName,
        editedAt: c.editedAt,
        editCount: c.editCount,
        deletedAt: c.deletedAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        reactions: reactionsByComment.get(c.id) ?? {},
        mentions: mentionsByComment.get(c.id) ?? [],
      };
    });

    res.json({
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  },
);

// POST /missions/:id/comments - Create comment (with mention parsing + notifications)
router.post(
  "/missions/:id/comments",
  validate({ params: missionIdParams, body: createCommentSchema }),
  auditWrite("mission_comment"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { body, parentId } = req.body;

    const [mission] = await db
      .select({ id: missions.id, organisationId: missions.organisationId })
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!mission) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }

    if (parentId) {
      const [parent] = await db
        .select({ id: missionComments.id, missionId: missionComments.missionId })
        .from(missionComments)
        .where(eq(missionComments.id, parentId))
        .limit(1);
      if (!parent || parent.missionId !== id) {
        throw ApiError.badRequest("VALIDATION_ERROR", "parentId must reference a comment on this mission");
      }
    }

    const authorUserId = req.user!.sub;

    const [comment] = await db
      .insert(missionComments)
      .values({
        missionId: id,
        body,
        parentId: parentId ?? null,
        authorUserId,
      })
      .returning();

    const parsed = extractMentions(body);
    if (parsed.length > 0) {
      const resolved = await resolveMentions(
        mission.organisationId,
        parsed.map((p) => p.handle),
      );
      if (resolved.length > 0) {
        await replaceMentions(comment!.id, resolved);
        const actorName = await getAuthorName(authorUserId);
        await notifyMentions({
          organisationId: mission.organisationId,
          missionId: id,
          commentId: comment!.id,
          commentBody: body,
          actorName,
          mentions: resolved.filter((m) => m.userId !== authorUserId),
        });
      }
    }

    const actorDisplayName = await getAuthorName(authorUserId);
    emitCommentNew(id, {
      missionId: id,
      commentId: comment!.id,
      actorUserId: authorUserId,
      body,
      parentId: parentId ?? null,
      authorName: actorDisplayName,
    });

    indexEntityForSearch(mission.organisationId, "comment", comment!.id, `Comment on mission`, body, {
      parentId: id,
      metadata: { authorUserId, missionId: id },
      sourceCreatedAt: comment!.createdAt ? new Date(comment!.createdAt) : null,
    }).catch(() => {});

    res.status(201).json(comment);
  },
);

// PATCH /missions/:id/comments/:commentId - Edit comment (saves previous body to history)
router.patch(
  "/missions/:id/comments/:commentId",
  validate({ params: commentIdParams, body: updateCommentSchema }),
  auditWrite("mission_comment"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, commentId } = req.params as { id: string; commentId: string };
    const { body } = req.body as { body: string };
    const viewer = req.user!.sub;

    const [comment] = await db
      .select()
      .from(missionComments)
      .where(and(eq(missionComments.id, commentId), eq(missionComments.missionId, id)))
      .limit(1);

    if (!comment) throw ApiError.notFound("NOT_FOUND", "Comment not found");
    if (comment.deletedAt) throw ApiError.badRequest("VALIDATION_ERROR", "Cannot edit deleted comment");
    if (comment.authorUserId !== viewer) {
      throw ApiError.forbidden("Only the author can edit this comment");
    }

    if (body === comment.body) {
      res.json(comment);
      return;
    }

    const [mission] = await db
      .select({ organisationId: missions.organisationId })
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);
    if (!mission) throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");

    const now = new Date();

    const [updated] = await db.transaction(async (tx) => {
      await tx.insert(missionCommentEdits).values({
        commentId,
        previousBody: comment.body,
        editedByUserId: viewer,
      });
      return tx
        .update(missionComments)
        .set({
          body,
          editedAt: now,
          editCount: sql`${missionComments.editCount} + 1`,
          updatedAt: now,
        })
        .where(eq(missionComments.id, commentId))
        .returning();
    });

    const parsed = extractMentions(body);
    const resolved = parsed.length
      ? await resolveMentions(
          mission.organisationId,
          parsed.map((p) => p.handle),
        )
      : [];

    const existing = await db
      .select({
        userId: missionCommentMentions.mentionedUserId,
        agentId: missionCommentMentions.mentionedAgentId,
      })
      .from(missionCommentMentions)
      .where(eq(missionCommentMentions.commentId, commentId));

    await replaceMentions(commentId, resolved);

    const existingKeys = new Set(existing.map((e) => `${e.userId ?? ""}|${e.agentId ?? ""}`));
    const newOnes = resolved.filter((m) => !existingKeys.has(`${m.userId ?? ""}|${m.agentId ?? ""}`));
    if (newOnes.length > 0) {
      const actorName = await getAuthorName(viewer);
      await notifyMentions({
        organisationId: mission.organisationId,
        missionId: id,
        commentId,
        commentBody: body,
        actorName,
        mentions: newOnes.filter((m) => m.userId !== viewer),
      });
    }

    emitCommentUpdate(id, {
      missionId: id,
      commentId,
      actorUserId: viewer,
      body,
    });

    res.json(updated);
  },
);

// DELETE /missions/:id/comments/:commentId - Soft delete
router.delete(
  "/missions/:id/comments/:commentId",
  validate({ params: commentIdParams }),
  auditWrite("mission_comment"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, commentId } = req.params as { id: string; commentId: string };
    const viewer = req.user!.sub;

    const [comment] = await db
      .select()
      .from(missionComments)
      .where(and(eq(missionComments.id, commentId), eq(missionComments.missionId, id)))
      .limit(1);
    if (!comment) throw ApiError.notFound("NOT_FOUND", "Comment not found");
    if (comment.deletedAt) {
      res.status(204).end();
      return;
    }
    if (comment.authorUserId !== viewer) {
      throw ApiError.forbidden("Only the author can delete this comment");
    }

    const now = new Date();
    await db
      .update(missionComments)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(missionComments.id, commentId));

    emitCommentDelete(id, {
      missionId: id,
      commentId,
      actorUserId: viewer,
    });

    res.status(204).end();
  },
);

// GET /missions/:id/comments/:commentId/history - Edit history
router.get(
  "/missions/:id/comments/:commentId/history",
  validate({ params: commentIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, commentId } = req.params as { id: string; commentId: string };

    const [comment] = await db
      .select({ id: missionComments.id })
      .from(missionComments)
      .where(and(eq(missionComments.id, commentId), eq(missionComments.missionId, id)))
      .limit(1);
    if (!comment) throw ApiError.notFound("NOT_FOUND", "Comment not found");

    const rows = await db
      .select({
        id: missionCommentEdits.id,
        previousBody: missionCommentEdits.previousBody,
        editedByUserId: missionCommentEdits.editedByUserId,
        editedByAgentId: missionCommentEdits.editedByAgentId,
        editedAt: missionCommentEdits.editedAt,
      })
      .from(missionCommentEdits)
      .where(eq(missionCommentEdits.commentId, commentId))
      .orderBy(desc(missionCommentEdits.editedAt));

    res.json({ data: rows });
  },
);

// POST /missions/:id/comments/:commentId/reactions - Add reaction (idempotent)
router.post(
  "/missions/:id/comments/:commentId/reactions",
  validate({ params: commentIdParams, body: reactionSchema }),
  auditWrite("mission_reaction"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, commentId } = req.params as { id: string; commentId: string };
    const { emoji } = req.body as { emoji: string };
    const viewer = req.user!.sub;

    const [comment] = await db
      .select({ id: missionComments.id })
      .from(missionComments)
      .where(and(eq(missionComments.id, commentId), eq(missionComments.missionId, id), isNull(missionComments.deletedAt)))
      .limit(1);
    if (!comment) throw ApiError.notFound("NOT_FOUND", "Comment not found");

    const existing = await db
      .select({ id: missionCommentReactions.id })
      .from(missionCommentReactions)
      .where(
        and(
          eq(missionCommentReactions.commentId, commentId),
          eq(missionCommentReactions.emoji, emoji),
          eq(missionCommentReactions.reactorUserId, viewer),
        ),
      )
      .limit(1);

    if (existing.length === 0) {
      await db.insert(missionCommentReactions).values({
        commentId,
        emoji,
        reactorUserId: viewer,
      });
    }

    const rows = await db
      .select()
      .from(missionCommentReactions)
      .where(eq(missionCommentReactions.commentId, commentId));

    const summary: Record<string, { count: number; reacted: boolean }> = {};
    for (const r of rows) {
      const entry = summary[r.emoji] ?? { count: 0, reacted: false };
      entry.count += 1;
      if (r.reactorUserId === viewer) entry.reacted = true;
      summary[r.emoji] = entry;
    }

    emitCommentReaction(id, {
      missionId: id,
      commentId,
      actorUserId: viewer,
      emoji,
      action: "add",
    });

    res.status(201).json({ reactions: summary });
  },
);

// DELETE /missions/:id/comments/:commentId/reactions/:emoji - Remove reaction
router.delete(
  "/missions/:id/comments/:commentId/reactions",
  validate({ params: commentIdParams, body: reactionSchema }),
  auditWrite("mission_reaction"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { id, commentId } = req.params as { id: string; commentId: string };
    const { emoji } = req.body as { emoji: string };
    const viewer = req.user!.sub;

    const [comment] = await db
      .select({ id: missionComments.id })
      .from(missionComments)
      .where(and(eq(missionComments.id, commentId), eq(missionComments.missionId, id)))
      .limit(1);
    if (!comment) throw ApiError.notFound("NOT_FOUND", "Comment not found");

    await db
      .delete(missionCommentReactions)
      .where(
        and(
          eq(missionCommentReactions.commentId, commentId),
          eq(missionCommentReactions.emoji, emoji),
          eq(missionCommentReactions.reactorUserId, viewer),
        ),
      );

    const rows = await db
      .select()
      .from(missionCommentReactions)
      .where(eq(missionCommentReactions.commentId, commentId));

    const summary: Record<string, { count: number; reacted: boolean }> = {};
    for (const r of rows) {
      const entry = summary[r.emoji] ?? { count: 0, reacted: false };
      entry.count += 1;
      if (r.reactorUserId === viewer) entry.reacted = true;
      summary[r.emoji] = entry;
    }

    emitCommentReaction(id, {
      missionId: id,
      commentId,
      actorUserId: viewer,
      emoji,
      action: "remove",
    });

    res.json({ reactions: summary });
  },
);

// ── Labels ─────────────────────────────────────────────────────────────────
// Org-scoped label registry used by the missions list filter and by the
// mission detail page. Labels are plain name+color tags, deduped per org.

const labelIdParams = z.object({
  orgId: z.string().uuid(),
  labelId: z.string().uuid(),
});

const createLabelSchema = z.object({
  name: z.string().min(1).max(100),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex like #868e96")
    .default("#868e96"),
});

router.get(
  "/organisations/:orgId/labels",
  validate({ params: orgScopedParams }),
  tenantContext,
  requirePermission("missions", "read"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const rows = await db
      .select({ id: labels.id, name: labels.name, color: labels.color })
      .from(labels)
      .where(eq(labels.organisationId, req.organisationId!))
      .orderBy(asc(labels.name));
    res.json({ data: rows });
  },
);

router.post(
  "/organisations/:orgId/labels",
  validate({ params: orgScopedParams, body: createLabelSchema }),
  tenantContext,
  requirePermission("missions", "write"),
  auditWrite("label"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const body = req.body as z.infer<typeof createLabelSchema>;
    try {
      const [row] = await db
        .insert(labels)
        .values({
          organisationId: req.organisationId!,
          name: body.name,
          color: body.color,
        })
        .returning();
      res.status(201).json({ id: row!.id, name: row!.name, color: row!.color });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("uq_labels_org_name")) {
        throw ApiError.conflict("LABEL_DUPLICATE", `A label named "${body.name}" already exists`);
      }
      throw err;
    }
  },
);

router.delete(
  "/organisations/:orgId/labels/:labelId",
  validate({ params: labelIdParams }),
  tenantContext,
  requirePermission("missions", "write"),
  auditWrite("label"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { labelId } = req.params as z.infer<typeof labelIdParams>;
    const result = await db
      .delete(labels)
      .where(and(eq(labels.id, labelId), eq(labels.organisationId, req.organisationId!)))
      .returning();
    if (result.length === 0) {
      throw ApiError.notFound("LABEL_NOT_FOUND", "Label not found");
    }
    res.status(204).end();
  },
);

// GET /organisations/:orgId/mentionables - Autocomplete users + agents
router.get(
  "/organisations/:orgId/mentionables",
  validate({ params: orgScopedParams, query: mentionableQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { q, limit } = mentionableQuery.parse(req.query);
    const data = await searchMentionables(orgId, q, limit);
    res.json({ data });
  },
);

export default router;
