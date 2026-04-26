import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import { getDatabase, agents, missions, projects, objectifs, workflowTemplates } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { tenantContext } from "../../middleware/tenant.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  getRun,
  listRuns,
  startRun,
} from "../../services/workflow.js";

const router = Router();

const orgScopedParams = z.object({
  orgId: z.string().min(1),
});

const templateParams = z.object({
  orgId: z.string().min(1),
  id: z.string().uuid(),
});

const createTemplateSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().nullish(),
  icon: z.string().max(50).optional().default("workflow"),
  graph: z.object({
    nodes: z.array(z.object({
      id: z.string(),
      type: z.string(),
      position: z.object({ x: z.number(), y: z.number() }),
      data: z.record(z.string(), z.unknown()),
    })),
    edges: z.array(z.object({
      id: z.string(),
      source: z.string(),
      target: z.string(),
      data: z.record(z.string(), z.unknown()).optional(),
    })),
  }),
});

const updateTemplateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().nullish(),
  icon: z.string().max(50).optional(),
  graph: z.object({
    nodes: z.array(z.object({
      id: z.string(),
      type: z.string(),
      position: z.object({ x: z.number(), y: z.number() }),
      data: z.record(z.string(), z.unknown()),
    })),
    edges: z.array(z.object({
      id: z.string(),
      source: z.string(),
      target: z.string(),
      data: z.record(z.string(), z.unknown()).optional(),
    })),
  }).optional(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/workflow",
  validate({ params: orgScopedParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;

    const [orgAgents, orgMissions, orgProjects, orgObjectifs] = await Promise.all([
      db
        .select({
          id: agents.id,
          name: agents.name,
          title: agents.title,
          role: agents.role,
          status: agents.status,
          icon: agents.icon,
          reportsTo: agents.reportsTo,
        })
        .from(agents)
        .where(eq(agents.organisationId, orgId)),
      db
        .select({
          id: missions.id,
          identifier: missions.identifier,
          title: missions.title,
          status: missions.status,
          priority: missions.priority,
          assigneeAgentId: missions.assigneeAgentId,
          parentId: missions.parentId,
          objectifId: missions.objectifId,
          projectId: missions.projectId,
          dueDate: missions.dueDate,
          createdAt: missions.createdAt,
        })
        .from(missions)
        .where(eq(missions.organisationId, orgId)),
      db
        .select({
          id: projects.id,
          name: projects.name,
        })
        .from(projects)
        .where(eq(projects.organisationId, orgId)),
      db
        .select({
          id: objectifs.id,
          title: objectifs.title,
        })
        .from(objectifs)
        .where(eq(objectifs.organisationId, orgId)),
    ]);

    res.json({
      agents: orgAgents.map((a) => {
        const deptMap: Record<string, string> = {
          ceo: "Executive", cto: "Engineering", vp: "Product",
          lead: "Engineering", manager: "Product", developer: "Engineering",
          designer: "Product", qa: "Engineering", ic: "Engineering",
          director: "Engineering",
        };
        return {
          ...a,
          department: deptMap[a.role] ?? "General",
          workload: 0,
          capacity: 5,
        };
      }),
      missions: orgMissions.map((m) => ({
        ...m,
        sprintId: null,
      })),
      projects: orgProjects,
      objectifs: orgObjectifs,
      sprints: [],
    });
  },
);

// --- Workflow Templates CRUD ---

router.get(
  "/organisations/:orgId/workflow-templates",
  validate({ params: orgScopedParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;

    const rows = await db
      .select()
      .from(workflowTemplates)
      .where(eq(workflowTemplates.organisationId, orgId))
      .orderBy(desc(workflowTemplates.createdAt));

    res.json({ data: rows });
  },
);

router.get(
  "/organisations/:orgId/workflow-templates/:id",
  validate({ params: templateParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;
    const id = req.params.id as string;

    const [row] = await db
      .select()
      .from(workflowTemplates)
      .where(and(eq(workflowTemplates.id, id), eq(workflowTemplates.organisationId, orgId)));

    if (!row) throw ApiError.notFound("NOT_FOUND", "Workflow template not found");

    res.json(row);
  },
);

router.post(
  "/organisations/:orgId/workflow-templates",
  validate({ params: orgScopedParams, body: createTemplateSchema }),
  tenantContext,
  auditWrite("workflow_template"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;

    const [row] = await db
      .insert(workflowTemplates)
      .values({
        organisationId: orgId,
        name: req.body.name,
        description: req.body.description ?? null,
        icon: req.body.icon,
        graph: req.body.graph,
      })
      .returning();

    res.status(201).json(row);
  },
);

router.patch(
  "/organisations/:orgId/workflow-templates/:id",
  validate({ params: templateParams, body: updateTemplateSchema }),
  tenantContext,
  auditWrite("workflow_template"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;
    const id = req.params.id as string;

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.icon !== undefined) updates.icon = req.body.icon;
    if (req.body.graph !== undefined) updates.graph = req.body.graph;

    const [row] = await db
      .update(workflowTemplates)
      .set(updates)
      .where(and(eq(workflowTemplates.id, id), eq(workflowTemplates.organisationId, orgId)))
      .returning();

    if (!row) throw ApiError.notFound("NOT_FOUND", "Workflow template not found");

    res.json(row);
  },
);

router.delete(
  "/organisations/:orgId/workflow-templates/:id",
  validate({ params: templateParams }),
  tenantContext,
  auditWrite("workflow_template"),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const orgId = req.organisationId!;
    const id = req.params.id as string;

    const [row] = await db
      .delete(workflowTemplates)
      .where(and(eq(workflowTemplates.id, id), eq(workflowTemplates.organisationId, orgId)))
      .returning();

    if (!row) throw ApiError.notFound("NOT_FOUND", "Workflow template not found");

    res.json({ deleted: true });
  },
);

// --- Workflow Runs ---

const runInputSchema = z.object({
  input: z.record(z.string(), z.unknown()).optional(),
});

const runIdParams = z.object({
  orgId: z.string().min(1),
  runId: z.string().uuid(),
});

router.post(
  "/organisations/:orgId/workflow-templates/:id/run",
  validate({ params: templateParams, body: runInputSchema }),
  tenantContext,
  auditWrite("workflow_run", "start"),
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const run = await startRun({
      templateId: req.params.id as string,
      organisationId: orgId,
      userId: req.user?.sub ?? null,
      triggerKind: "manual",
      input: req.body.input ?? {},
    });
    res.status(202).json(run);
  },
);

router.get(
  "/organisations/:orgId/workflow-runs/:runId",
  validate({ params: runIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const run = await getRun(req.params.runId as string, req.organisationId!);
    if (!run) throw ApiError.notFound("WORKFLOW_RUN_NOT_FOUND");
    res.json(run);
  },
);

router.get(
  "/organisations/:orgId/workflow-templates/:id/runs",
  validate({ params: templateParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { limit, offset } = req.query as { limit?: string; offset?: string };
    const runs = await listRuns(
      req.params.id as string,
      req.organisationId!,
      {
        limit: limit ? Number(limit) : undefined,
        offset: offset ? Number(offset) : undefined,
      },
    );
    res.json({ data: runs });
  },
);

export default router;
