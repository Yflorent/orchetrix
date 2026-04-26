import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  createReplayScenario,
  getReplayScenario,
  listReplayScenarios,
  startReplayRun,
  getReplayRun,
  getReplayRunResults,
  exportReplayDiffReport,
} from "../../services/replay.js";

const router = Router();

router.param("orgId", resolveDefaultOrgId);

const orgIdParams = z.object({
  orgId: z.string().uuid(),
});

const scenarioIdParams = z.object({
  orgId: z.string().uuid(),
  scenarioId: z.string().uuid(),
});

const runIdParams = z.object({
  orgId: z.string().uuid(),
  scenarioId: z.string().uuid(),
  runId: z.string().uuid(),
});

const createScenarioSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  sourcePulseIds: z.array(z.string().uuid()).optional(),
  filterCriteria: z
    .object({
      agentId: z.string().uuid().optional(),
      missionId: z.string().uuid().optional(),
      fromDate: z.string().datetime().optional(),
      toDate: z.string().datetime().optional(),
      pulseType: z.string().optional(),
    })
    .optional(),
  paramOverrides: z.record(z.string(), z.unknown()).optional(),
});

const startRunSchema = z.object({
  paramOverrides: z.record(z.string(), z.unknown()).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.use(authenticate);

router.post(
  "/organisations/:orgId/replay-scenarios",
  validate({ params: orgIdParams, body: createScenarioSchema }),
  auditWrite("replay_scenario"),
  async (req: Request, res: Response) => {
    const scenario = await createReplayScenario({
      organisationId: req.params.orgId as string,
      ...req.body,
      createdByUserId: (req as any).user?.sub,
    });
    res.status(201).json(scenario);
  },
);

router.get(
  "/organisations/:orgId/replay-scenarios",
  validate({ params: orgIdParams, query: listQuerySchema }),
  async (req: Request, res: Response) => {
    const { page, limit } = listQuerySchema.parse(req.query);
    const result = await listReplayScenarios(req.params.orgId as string, page, limit);
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/replay-scenarios/:scenarioId",
  validate({ params: scenarioIdParams }),
  async (req: Request, res: Response) => {
    const scenario = await getReplayScenario(req.params.scenarioId as string);
    res.json(scenario);
  },
);

router.post(
  "/organisations/:orgId/replay-scenarios/:scenarioId/runs",
  validate({ params: scenarioIdParams, body: startRunSchema }),
  auditWrite("replay_run"),
  async (req: Request, res: Response) => {
    const run = await startReplayRun(req.params.scenarioId as string, req.body.paramOverrides);
    res.status(201).json(run);
  },
);

router.get(
  "/organisations/:orgId/replay-scenarios/:scenarioId/runs/:runId",
  validate({ params: runIdParams }),
  async (req: Request, res: Response) => {
    const run = await getReplayRun(req.params.runId as string);
    res.json(run);
  },
);

router.get(
  "/organisations/:orgId/replay-scenarios/:scenarioId/runs/:runId/results",
  validate({ params: runIdParams }),
  async (req: Request, res: Response) => {
    const results = await getReplayRunResults(req.params.runId as string);
    res.json(results);
  },
);

router.get(
  "/organisations/:orgId/replay-scenarios/:scenarioId/runs/:runId/diff-report",
  validate({ params: runIdParams }),
  async (req: Request, res: Response) => {
    const report = await exportReplayDiffReport(req.params.runId as string);
    res.setHeader("Content-Type", "text/markdown");
    res.setHeader("Content-Disposition", `attachment; filename="replay-diff-${req.params.runId}.md"`);
    res.send(report);
  },
);

export default router;
