import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq, and, desc, isNull } from "drizzle-orm";
import { getDatabase, pulses, pulseMetrics, agents, missions, organisations } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  triggerPulse,
  cancelPulse,
  getPulseRun,
  getPulseRunLogs,
  getAgentPulseRuns,
  triggerByWebhook,
  getSimulationResult,
  getAgentSimulations,
  compareSimulationWithReal,
  getSimulationConfig,
  updateSimulationConfig,
} from "../../services/pulse.js";
import type { PulseTrigger } from "@orchestrix/shared";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgScopedParams = z.object({ orgId: z.string().uuid() });

const orgPulsesQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().optional(),
});

const agentIdParams = z.object({
  id: z.string().uuid(),
});

const runIdParams = z.object({
  runId: z.string().uuid(),
});

const triggerBody = z.object({
  trigger: z.enum(["schedule", "event", "mention", "webhook", "manual"]).default("manual"),
  missionId: z.string().uuid().optional(),
  // Free-form task to hand the agent. Without this, a missionless pulse asks
  // the LLM "execute pulse run <uuid>" which is meaningless and burns tokens.
  prompt: z.string().trim().min(1).max(8000).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  dryRun: z.boolean().optional(),
});

const compareBody = z.object({
  realPulseId: z.string().uuid(),
});

const simulationConfigBody = z.object({
  enabled: z.boolean().optional(),
  defaultDryRun: z.boolean().optional(),
  captureOutputs: z.boolean().optional(),
  mockAdapterResponses: z.boolean().optional(),
  maxSimulationDurationMs: z.number().int().min(1000).max(300_000).optional(),
  allowedTriggers: z.array(z.enum(["schedule", "event", "mention", "webhook", "manual"])).optional(),
});

const pulseRunsQuery = z.object({
  status: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const webhookParams = z.object({
  id: z.string().uuid(),
});

const webhookBody = z.object({
  organisationId: z.string().uuid(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/pulses",
  validate({ params: orgScopedParams, query: orgPulsesQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const orgId = req.organisationId!;
    const { limit, status } = orgPulsesQuery.parse(req.query);
    const db = getDatabase();

    const conditions = [eq(pulses.organisationId, orgId)];
    if (status) conditions.push(eq(pulses.status, status));

    const rows = await db
      .select({
        id: pulses.id,
        agentId: pulses.agentId,
        agentName: agents.name,
        missionId: pulses.missionId,
        missionTitle: missions.title,
        status: pulses.status,
        type: pulses.type,
        startedAt: pulses.startedAt,
        finishedAt: pulses.finishedAt,
        durationMs: pulses.durationMs,
        tokensIn: pulseMetrics.tokensIn,
        tokensOut: pulseMetrics.tokensOut,
        cost: pulseMetrics.cost,
      })
      .from(pulses)
      .innerJoin(agents, eq(pulses.agentId, agents.id))
      .leftJoin(missions, eq(pulses.missionId, missions.id))
      .leftJoin(pulseMetrics, eq(pulses.id, pulseMetrics.pulseId))
      .where(and(...conditions))
      .orderBy(desc(pulses.createdAt))
      .limit(limit);

    const data = rows.map((r) => ({
      id: r.id,
      agentId: r.agentId,
      agentName: r.agentName,
      missionId: r.missionId,
      missionTitle: r.missionTitle,
      status: r.status,
      type: r.type,
      startedAt: r.startedAt?.toISOString() ?? null,
      finishedAt: r.finishedAt?.toISOString() ?? null,
      durationMs: r.durationMs,
      tokensIn: r.tokensIn ?? 0,
      tokensOut: r.tokensOut ?? 0,
      cost: Number(r.cost ?? 0),
    }));

    res.json({ data });
  },
);

router.post(
  "/agents/:id/pulse",
  validate({ params: agentIdParams, body: triggerBody }),
  auditWrite("pulse"),
  async (req: Request, res: Response) => {
    const agentId = req.params.id as string;
    const { trigger, missionId, prompt, config, metadata, dryRun } = req.body as z.infer<typeof triggerBody>;

    const organisationId = req.user!.organisationId!;

    const mergedMetadata = prompt
      ? { ...(metadata ?? {}), prompt }
      : metadata;

    const pulse = await triggerPulse({
      agentId,
      organisationId,
      trigger: trigger as PulseTrigger,
      missionId,
      config,
      metadata: mergedMetadata,
      dryRun,
    });

    res.status(201).json(pulse);
  },
);

router.get(
  "/agents/:id/pulse-runs",
  validate({ params: agentIdParams, query: pulseRunsQuery }),
  async (req: Request, res: Response) => {
    const agentId = req.params.id as string;
    const { status, limit, offset } = req.query as unknown as z.infer<typeof pulseRunsQuery>;

    const runs = await getAgentPulseRuns(agentId, { status, limit, offset });
    res.json(runs);
  },
);

router.get(
  "/pulse-runs/:runId",
  validate({ params: runIdParams }),
  async (req: Request, res: Response) => {
    const runId = req.params.runId as string;
    const pulse = await getPulseRun(runId);
    res.json(pulse);
  },
);

router.get(
  "/pulse-runs/:runId/logs",
  validate({ params: runIdParams }),
  async (req: Request, res: Response) => {
    const runId = req.params.runId as string;
    const logs = await getPulseRunLogs(runId);
    res.json(logs);
  },
);

router.post(
  "/pulse-runs/:runId/cancel",
  validate({ params: runIdParams }),
  auditWrite("pulse_run", "cancel"),
  async (req: Request, res: Response) => {
    const runId = req.params.runId as string;
    const pulse = await cancelPulse(runId);
    res.json(pulse);
  },
);

router.get(
  "/pulse-runs/:runId/simulation",
  validate({ params: runIdParams }),
  async (req: Request, res: Response) => {
    const runId = req.params.runId as string;
    const result = await getSimulationResult(runId);
    res.json(result);
  },
);

router.post(
  "/pulse-runs/:runId/simulation/compare",
  validate({ params: runIdParams, body: compareBody }),
  auditWrite("simulation", "compare"),
  async (req: Request, res: Response) => {
    const runId = req.params.runId as string;
    const { realPulseId } = req.body as z.infer<typeof compareBody>;
    const diff = await compareSimulationWithReal(runId, realPulseId);
    res.json(diff);
  },
);

router.get(
  "/agents/:id/simulations",
  validate({ params: agentIdParams, query: pulseRunsQuery }),
  async (req: Request, res: Response) => {
    const agentId = req.params.id as string;
    const { limit, offset } = req.query as unknown as z.infer<typeof pulseRunsQuery>;
    const results = await getAgentSimulations(agentId, { limit, offset });
    res.json(results);
  },
);

router.get(
  "/simulation/config",
  async (req: Request, res: Response) => {
    const organisationId = req.user!.organisationId!;
    const config = await getSimulationConfig(organisationId);
    res.json(config);
  },
);

router.put(
  "/simulation/config",
  validate({ body: simulationConfigBody }),
  auditWrite("simulation", "update_config"),
  async (req: Request, res: Response) => {
    const organisationId = req.user!.organisationId!;
    const config = await updateSimulationConfig(
      organisationId,
      req.body as z.infer<typeof simulationConfigBody>,
    );
    res.json(config);
  },
);

router.post(
  "/webhooks/pulse/:id",
  validate({ params: webhookParams, body: webhookBody }),
  auditWrite("pulse", "webhook_trigger"),
  async (req: Request, res: Response) => {
    const agentId = req.params.id as string;
    const { organisationId, payload } = req.body as z.infer<typeof webhookBody>;

    const pulse = await triggerByWebhook(agentId, organisationId, payload ?? {});
    res.status(201).json(pulse);
  },
);

// GET /simulation/latest — returns the most recent completed simulation
// for the caller's org, or an empty SimulationData shape if none exist.
// Used by apps/web/src/pages/simulation/use-simulation-console.ts.
router.get("/simulation/latest", async (req: Request, res: Response) => {
  const db = getDatabase();
  let organisationId: string | null = req.user?.organisationId ?? null;
  if (!organisationId) {
    const [firstOrg] = await db
      .select({ id: organisations.id })
      .from(organisations)
      .where(isNull(organisations.archivedAt))
      .limit(1);
    organisationId = firstOrg?.id ?? null;
  }

  const [orgAgents, orgMissions] = await Promise.all([
    organisationId
      ? db
          .select({
            id: agents.id,
            name: agents.name,
            title: agents.title,
            status: agents.status,
          })
          .from(agents)
          .where(eq(agents.organisationId, organisationId))
          .limit(50)
      : Promise.resolve([]),
    organisationId
      ? db
          .select({
            id: missions.id,
            identifier: missions.identifier,
            title: missions.title,
            status: missions.status,
            priority: missions.priority,
            assigneeAgentId: missions.assigneeAgentId,
          })
          .from(missions)
          .where(eq(missions.organisationId, organisationId))
          .orderBy(desc(missions.createdAt))
          .limit(50)
      : Promise.resolve([]),
  ]);

  const [latestSimPulse] = organisationId
    ? await db
        .select({
          id: pulses.id,
          startedAt: pulses.startedAt,
          finishedAt: pulses.finishedAt,
          status: pulses.status,
        })
        .from(pulses)
        .where(and(eq(pulses.organisationId, organisationId), eq(pulses.simulation, true)))
        .orderBy(desc(pulses.createdAt))
        .limit(1)
    : [];

  const nowIso = new Date().toISOString();
  const status = latestSimPulse
    ? latestSimPulse.status === "completed" || latestSimPulse.status === "error"
      ? latestSimPulse.status
      : "idle"
    : "idle";

  res.json({
    id: latestSimPulse?.id ?? "",
    name: latestSimPulse ? `Simulation ${latestSimPulse.id.slice(0, 8)}` : "Aucune simulation",
    status,
    startedAt: latestSimPulse?.startedAt?.toISOString() ?? nowIso,
    completedAt: latestSimPulse?.finishedAt?.toISOString() ?? null,
    agents: orgAgents.map((a) => ({
      id: a.id,
      name: a.name,
      title: a.title ?? "",
      status: a.status,
      currentMissionId: null,
    })),
    missions: orgMissions.map((m) => ({
      id: m.id,
      identifier: m.identifier,
      title: m.title,
      status: m.status,
      priority: m.priority,
      assigneeAgentId: m.assigneeAgentId,
    })),
    timeline: [],
    logs: [],
    diff: [],
    snapshot: {
      before: { missions: [], agents: [] },
      after: { missions: [], agents: [] },
    },
    progress: 0,
    currentStep: 0,
    totalSteps: 0,
  });
});

export default router;
