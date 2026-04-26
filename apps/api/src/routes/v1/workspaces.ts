import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, count, desc } from "drizzle-orm";
import {
  getDatabase,
  projectWorkspaces,
  projects,
  agentWorkspaces,
  agents,
} from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";

const router = Router();

const workspaceIdParams = z.object({
  id: z.string().uuid(),
});

const createWorkspaceSchema = z
  .object({
    projectId: z.string().uuid(),
    label: z.string().min(1).max(255).optional(),
    cwd: z.string().min(1).optional(),
    repoUrl: z.string().url().optional(),
    branch: z.string().max(255).optional(),
  })
  .refine((data) => data.cwd || data.repoUrl, {
    message: "At least one of cwd or repoUrl is required",
  });

const updateWorkspaceSchema = z.object({
  label: z.string().min(1).max(255).optional(),
  cwd: z.string().min(1).nullish(),
  repoUrl: z.string().url().nullish(),
  branch: z.string().max(255).nullish(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  projectId: z.string().uuid().optional(),
});

const agentIdParams = z.object({
  agentId: z.string().uuid(),
});

const assignWorkspaceSchema = z.object({
  workspaceId: z.string().uuid(),
  isActive: z.boolean().optional().default(false),
});

const agentWorkspaceParams = z.object({
  agentId: z.string().uuid(),
  workspaceId: z.string().uuid(),
});

router.use(authenticate);

router.post(
  "/workspaces",
  validate({ body: createWorkspaceSchema }),
  auditWrite("workspace"),
  async (req: Request, res: Response) => {
    const { projectId, label, cwd, repoUrl, branch } = req.body;
    const db = getDatabase();

    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      throw ApiError.notFound(
        "WORKSPACE_PROJECT_NOT_FOUND",
        "Project not found",
      );
    }

    const [workspace] = await db
      .insert(projectWorkspaces)
      .values({
        projectId,
        label: label ?? null,
        cwd: cwd ?? null,
        repoUrl: repoUrl ?? null,
        branch: branch ?? null,
      })
      .returning();

    res.status(201).json(workspace);
  },
);

router.get(
  "/workspaces",
  validate({ query: listQuerySchema }),
  async (req: Request, res: Response) => {
    const { page, limit, projectId } = listQuerySchema.parse(req.query);
    const db = getDatabase();
    const offset = (page - 1) * limit;

    const conditions = [];
    if (projectId) {
      conditions.push(eq(projectWorkspaces.projectId, projectId));
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, countResult] = await Promise.all([
      db
        .select()
        .from(projectWorkspaces)
        .where(where)
        .orderBy(desc(projectWorkspaces.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(projectWorkspaces).where(where),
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

router.get(
  "/workspaces/:id",
  validate({ params: workspaceIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [workspace] = await db
      .select()
      .from(projectWorkspaces)
      .where(eq(projectWorkspaces.id, req.params.id as string))
      .limit(1);

    if (!workspace) {
      throw ApiError.notFound("WORKSPACE_NOT_FOUND", "Workspace not found");
    }

    res.json(workspace);
  },
);

router.patch(
  "/workspaces/:id",
  validate({ params: workspaceIdParams, body: updateWorkspaceSchema }),
  auditWrite("workspace"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { label, cwd, repoUrl, branch } = req.body;

    const [existing] = await db
      .select()
      .from(projectWorkspaces)
      .where(eq(projectWorkspaces.id, req.params.id as string))
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("WORKSPACE_NOT_FOUND", "Workspace not found");
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (label !== undefined) updates.label = label;
    if (cwd !== undefined) updates.cwd = cwd;
    if (repoUrl !== undefined) updates.repoUrl = repoUrl;
    if (branch !== undefined) updates.branch = branch;

    const newCwd = cwd !== undefined ? cwd : existing.cwd;
    const newRepoUrl = repoUrl !== undefined ? repoUrl : existing.repoUrl;
    if (!newCwd && !newRepoUrl) {
      throw ApiError.badRequest(
        "WORKSPACE_REQUIRES_PATH",
        "Workspace must have at least one of cwd or repoUrl",
      );
    }

    const [updated] = await db
      .update(projectWorkspaces)
      .set(updates)
      .where(eq(projectWorkspaces.id, req.params.id as string))
      .returning();

    res.json(updated);
  },
);

router.delete(
  "/workspaces/:id",
  validate({ params: workspaceIdParams }),
  auditWrite("workspace"),
  async (req: Request, res: Response) => {
    const db = getDatabase();

    const [existing] = await db
      .select({ id: projectWorkspaces.id })
      .from(projectWorkspaces)
      .where(eq(projectWorkspaces.id, req.params.id as string))
      .limit(1);

    if (!existing) {
      throw ApiError.notFound("WORKSPACE_NOT_FOUND", "Workspace not found");
    }

    await db
      .delete(projectWorkspaces)
      .where(eq(projectWorkspaces.id, req.params.id as string));

    res.status(204).end();
  },
);

// --- Agent-Workspace association ---

router.get(
  "/agents/:agentId/workspaces",
  validate({ params: agentIdParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { agentId } = req.params;

    const [agent] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(eq(agents.id, agentId as string))
      .limit(1);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }

    const items = await db
      .select({
        id: agentWorkspaces.id,
        agentId: agentWorkspaces.agentId,
        workspaceId: agentWorkspaces.workspaceId,
        isActive: agentWorkspaces.isActive,
        assignedAt: agentWorkspaces.assignedAt,
        workspace: {
          id: projectWorkspaces.id,
          projectId: projectWorkspaces.projectId,
          label: projectWorkspaces.label,
          cwd: projectWorkspaces.cwd,
          repoUrl: projectWorkspaces.repoUrl,
          branch: projectWorkspaces.branch,
          createdAt: projectWorkspaces.createdAt,
        },
      })
      .from(agentWorkspaces)
      .innerJoin(
        projectWorkspaces,
        eq(agentWorkspaces.workspaceId, projectWorkspaces.id),
      )
      .where(eq(agentWorkspaces.agentId, agentId as string))
      .orderBy(desc(agentWorkspaces.assignedAt));

    res.json({ data: items });
  },
);

router.post(
  "/agents/:agentId/workspaces",
  validate({ params: agentIdParams, body: assignWorkspaceSchema }),
  auditWrite("agent_workspace"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { agentId } = req.params;
    const { workspaceId, isActive } = req.body;

    const [[agent], [workspace]] = await Promise.all([
      db
        .select({ id: agents.id })
        .from(agents)
        .where(eq(agents.id, agentId as string))
        .limit(1),
      db
        .select({ id: projectWorkspaces.id })
        .from(projectWorkspaces)
        .where(eq(projectWorkspaces.id, workspaceId))
        .limit(1),
    ]);

    if (!agent) {
      throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
    }
    if (!workspace) {
      throw ApiError.notFound("WORKSPACE_NOT_FOUND", "Workspace not found");
    }

    const [existing] = await db
      .select({ id: agentWorkspaces.id })
      .from(agentWorkspaces)
      .where(
        and(
          eq(agentWorkspaces.agentId, agentId as string),
          eq(agentWorkspaces.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (existing) {
      throw ApiError.conflict(
        "WORKSPACE_AGENT_ALREADY_ASSIGNED",
        "Agent is already assigned to this workspace",
      );
    }

    await db.transaction(async (tx) => {
      if (isActive) {
        await tx
          .update(agentWorkspaces)
          .set({ isActive: false })
          .where(eq(agentWorkspaces.agentId, agentId as string));
      }

      await tx.insert(agentWorkspaces).values({
        agentId: agentId as string,
        workspaceId,
        isActive,
      });
    });

    const [created] = await db
      .select()
      .from(agentWorkspaces)
      .where(
        and(
          eq(agentWorkspaces.agentId, agentId as string),
          eq(agentWorkspaces.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    res.status(201).json(created);
  },
);

router.patch(
  "/agents/:agentId/workspaces/:workspaceId/activate",
  validate({ params: agentWorkspaceParams }),
  auditWrite("agent_workspace", "activate"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { agentId, workspaceId } = req.params;

    const [assignment] = await db
      .select()
      .from(agentWorkspaces)
      .where(
        and(
          eq(agentWorkspaces.agentId, agentId as string),
          eq(agentWorkspaces.workspaceId, workspaceId as string),
        ),
      )
      .limit(1);

    if (!assignment) {
      throw ApiError.notFound(
        "WORKSPACE_NOT_FOUND",
        "Agent-workspace assignment not found",
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(agentWorkspaces)
        .set({ isActive: false })
        .where(eq(agentWorkspaces.agentId, agentId as string));

      await tx
        .update(agentWorkspaces)
        .set({ isActive: true })
        .where(
          and(
            eq(agentWorkspaces.agentId, agentId as string),
            eq(agentWorkspaces.workspaceId, workspaceId as string),
          ),
        );
    });

    res.json({ activated: true, workspaceId });
  },
);

router.delete(
  "/agents/:agentId/workspaces/:workspaceId",
  validate({ params: agentWorkspaceParams }),
  auditWrite("agent_workspace"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const { agentId, workspaceId } = req.params;

    const [existing] = await db
      .select({ id: agentWorkspaces.id })
      .from(agentWorkspaces)
      .where(
        and(
          eq(agentWorkspaces.agentId, agentId as string),
          eq(agentWorkspaces.workspaceId, workspaceId as string),
        ),
      )
      .limit(1);

    if (!existing) {
      throw ApiError.notFound(
        "WORKSPACE_NOT_FOUND",
        "Agent-workspace assignment not found",
      );
    }

    await db
      .delete(agentWorkspaces)
      .where(
        and(
          eq(agentWorkspaces.agentId, agentId as string),
          eq(agentWorkspaces.workspaceId, workspaceId as string),
        ),
      );

    res.status(204).end();
  },
);

export default router;
