import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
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

const agentIdParams = z.object({
  id: z.string().uuid(),
});

const runIdParams = z.object({
  runId: z.string().uuid(),
});

const triggerBody = z.object({
  trigger: z.enum(["schedule", "event", "mention", "webhook", "manual"]).default("manual"),
  missionId: z.string().uuid().optional(),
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

router.post(
  "/agents/:id/pulse",
  validate({ params: agentIdParams, body: triggerBody }),
  async (req: Request, res: Response) => {
    const agentId = req.params.id as string;
    const { trigger, missionId, config, metadata, dryRun } = req.body as z.infer<typeof triggerBody>;

    const organisationId = req.user!.organisationId!;

    const pulse = await triggerPulse({
      agentId,
      organisationId,
      trigger: trigger as PulseTrigger,
      missionId,
      config,
      metadata,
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
  async (req: Request, res: Response) => {
    const agentId = req.params.id as string;
    const { organisationId, payload } = req.body as z.infer<typeof webhookBody>;

    const pulse = await triggerByWebhook(agentId, organisationId, payload ?? {});
    res.status(201).json(pulse);
  },
);

export default router;
