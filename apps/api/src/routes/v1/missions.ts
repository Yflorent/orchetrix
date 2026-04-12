import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, or, ilike, count, desc, isNotNull, lt } from "drizzle-orm";
import {
  getDatabase,
  missions,
  missionComments,
  missionSequences,
  missionLabels,
  labels,
  missionDependencies,
  agents,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";

const LOCK_TIMEOUT_MINUTES = 30;

const router = Router();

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

const listCommentsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.use(authenticate);

// POST /organisations/:orgId/missions - Create mission
router.post(
  "/organisations/:orgId/missions",
  validate({ params: orgScopedParams, body: createMissionSchema }),
  tenantContext,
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

    res.status(201).json(mission);
  },
);

// GET /organisations/:orgId/missions - List missions
router.get(
  "/organisations/:orgId/missions",
  validate({ params: orgScopedParams, query: listMissionsQuery }),
  tenantContext,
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
      data: items.map((m) => ({ ...m, isLocked: !!m.lockedBy })),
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
      .returning({ id: missions.id });

    res.json({ expired: expired.length, ids: expired.map((e) => e.id) });
  },
);

// GET /missions/:id - Get mission by ID
router.get(
  "/missions/:id",
  validate({ params: missionIdParams }),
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

    res.json(updated);
  },
);

// POST /missions/:id/checkout - Atomic lock mission for an agent
router.post(
  "/missions/:id/checkout",
  validate({ params: missionIdParams, body: checkoutSchema }),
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


// GET /missions/:id/comments - List comments
router.get(
  "/missions/:id/comments",
  validate({ params: missionIdParams, query: listCommentsQuery }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { page, limit } = listCommentsQuery.parse(req.query);
    const offset = (page - 1) * limit;

    const [mission] = await db
      .select({ id: missions.id })
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!mission) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }

    const where = eq(missionComments.missionId, id);

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(missionComments)
        .where(where)
        .orderBy(desc(missionComments.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(missionComments).where(where),
    ]);

    const total = countResult[0]?.total ?? 0;

    res.json({
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  },
);

// POST /missions/:id/comments - Create comment
router.post(
  "/missions/:id/comments",
  validate({ params: missionIdParams, body: createCommentSchema }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const id = req.params.id as string;
    const { body, parentId } = req.body;

    const [mission] = await db
      .select({ id: missions.id })
      .from(missions)
      .where(eq(missions.id, id))
      .limit(1);

    if (!mission) {
      throw ApiError.notFound("MISSION_NOT_FOUND", "Mission not found");
    }

    const [comment] = await db
      .insert(missionComments)
      .values({
        missionId: id,
        body,
        parentId: parentId ?? null,
        authorUserId: req.user!.sub,
      })
      .returning();

    res.status(201).json(comment);
  },
);

export default router;
