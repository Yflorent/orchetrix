import { eq, and, desc, sql, inArray } from "drizzle-orm";
import {
  getDatabase,
  agents,
  organisations,
  pulses,
  pulseLogs,
  pulseMetrics,
  agentCosts,
  simulationResults,
  metricsRaw,
} from "@orchestrix/db";
import type { PulseTrigger, PulseContext, PulseResult, SimulationConfig, SimulationDiff } from "@orchestrix/shared";
import { AdapterFactory } from "../adapters/adapter.factory.js";
import { SimulationAdapter } from "../adapters/simulation.adapter.js";
import { mapAdapterError } from "../adapters/adapter.utils.js";
import { trackSpend, checkBudget } from "./budget.js";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";
import { getEnv } from "../config/index.js";
import { resolveKnowledgeContext } from "./context-sharing.js";

const log = createLogger("service:pulse");

const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  enabled: false,
  defaultDryRun: false,
  captureOutputs: true,
  mockAdapterResponses: true,
  maxSimulationDurationMs: 30_000,
  allowedTriggers: ["manual", "schedule", "event", "mention", "webhook"],
};

interface TriggerOptions {
  agentId: string;
  organisationId: string;
  trigger: PulseTrigger;
  missionId?: string;
  config?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  dryRun?: boolean;
}

interface PulseConfig {
  enabled: boolean;
  intervalSec: number;
  maxConcurrentRuns: number;
}

interface ScheduleHandle {
  agentId: string;
  intervalSec: number;
  timer?: ReturnType<typeof setInterval>;
  bullmq?: boolean;
}

const activeSchedules = new Map<string, ScheduleHandle>();

export async function triggerPulse(opts: TriggerOptions) {
  const db = getDatabase();

  const [agent] = await db
    .select()
    .from(agents)
    .where(eq(agents.id, opts.agentId))
    .limit(1);

  if (!agent) {
    throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
  }

  const isDryRun = await resolveSimulationMode(opts);

  if (!isDryRun && agent.status === "paused") {
    throw ApiError.badRequest("AGENT_BUDGET_EXCEEDED", "Agent is paused due to budget");
  }

  const pulseConfig = agent.pulseConfig as PulseConfig;

  if (!isDryRun) {
    const runningCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(pulses)
      .where(
        and(
          eq(pulses.agentId, opts.agentId),
          inArray(pulses.status, ["pending", "running"]),
        ),
      );

    if (runningCount[0]!.count >= pulseConfig.maxConcurrentRuns) {
      throw ApiError.conflict(
        "PULSE_CONCURRENT_LIMIT",
        `Agent has reached max concurrent pulses (${pulseConfig.maxConcurrentRuns})`,
      );
    }
  }

  const [pulse] = await db
    .insert(pulses)
    .values({
      organisationId: opts.organisationId,
      agentId: opts.agentId,
      missionId: opts.missionId ?? null,
      type: "heartbeat",
      status: "pending",
      triggeredBy: opts.trigger,
      config: opts.config ?? {},
      metadata: opts.metadata ?? {},
      simulation: isDryRun,
    })
    .returning();

  const modeLabel = isDryRun ? "[SIMULATION] " : "";
  await addPulseLog(pulse!.id, "info", `${modeLabel}Pulse triggered via ${opts.trigger}`);

  if (isDryRun) {
    executeSimulationPulse(pulse!.id, agent, opts).catch((err) => {
      log.error({ err, pulseId: pulse!.id }, "simulation pulse execution failed");
    });
  } else {
    executePulse(pulse!.id, agent, opts).catch((err) => {
      log.error({ err, pulseId: pulse!.id }, "pulse execution failed");
    });
  }

  return pulse!;
}

async function executePulse(
  pulseId: string,
  agent: typeof agents.$inferSelect,
  opts: TriggerOptions,
) {
  const db = getDatabase();
  const startedAt = new Date();

  await db
    .update(pulses)
    .set({ status: "running", startedAt })
    .where(eq(pulses.id, pulseId));

  await db
    .update(agents)
    .set({ status: "working", lastPulseAt: startedAt, updatedAt: new Date() })
    .where(eq(agents.id, agent.id));

  await addPulseLog(pulseId, "info", "Pulse execution started");

  let result: PulseResult | undefined;
  try {
    const budgetStatus = await checkBudget(agent.id);
    if (budgetStatus.isPaused) {
      throw ApiError.badRequest("AGENT_BUDGET_EXCEEDED", "Budget exceeded during execution");
    }

    const env = getEnv();
    const context: PulseContext = {
      runId: pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      trigger: opts.trigger,
      apiEndpoint: `http://localhost:${env.PORT ?? 3001}/api/v1`,
      apiToken: "",
      environment: {},
    };

    if (opts.missionId) {
      const { missions } = await import("@orchestrix/db");
      const [mission] = await db
        .select()
        .from(missions)
        .where(eq(missions.id, opts.missionId))
        .limit(1);
      if (mission) {
        context.mission = {
          id: mission.id,
          title: mission.title,
          description: mission.description,
          status: mission.status,
          priority: mission.priority,
        };
      }
    }

    const knowledgeCtx = await resolveKnowledgeContext({
      agentId: agent.id,
      organisationId: opts.organisationId,
      missionId: opts.missionId,
      missionTitle: context.mission?.title,
      missionDescription: context.mission?.description,
    });
    if (knowledgeCtx) {
      context.knowledge = knowledgeCtx;

      const documentIds = [...new Set(knowledgeCtx.chunks.map((c) => c.documentId))];
      await addPulseLog(pulseId, "info", `KB context injected: ${knowledgeCtx.totalChunks} chunks from ${documentIds.length} documents (${knowledgeCtx.totalTokens} tokens)`, {
        documentIds,
        totalChunks: knowledgeCtx.totalChunks,
        totalTokens: knowledgeCtx.totalTokens,
        cached: !!knowledgeCtx.cachedAt,
        chunks: knowledgeCtx.chunks.map((c) => ({
          documentId: c.documentId,
          documentTitle: c.documentTitle,
          chunkIndex: c.chunkIndex,
          tokenCount: c.tokenCount,
          similarity: c.similarity,
        })),
      });

      await db.insert(metricsRaw).values([
        {
          organisationId: opts.organisationId,
          agentId: agent.id,
          missionId: opts.missionId ?? null,
          name: "kb.injection.tokens",
          source: "pulse",
          value: String(knowledgeCtx.totalTokens),
          unit: "tokens",
          tags: { pulseId, documentIds },
          timestamp: new Date(),
        },
        {
          organisationId: opts.organisationId,
          agentId: agent.id,
          missionId: opts.missionId ?? null,
          name: "kb.injection.chunks",
          source: "pulse",
          value: String(knowledgeCtx.totalChunks),
          unit: "chunks",
          tags: { pulseId, documentIds },
          timestamp: new Date(),
        },
        {
          organisationId: opts.organisationId,
          agentId: agent.id,
          missionId: opts.missionId ?? null,
          name: "kb.injection.documents",
          source: "pulse",
          value: String(documentIds.length),
          unit: "documents",
          tags: { pulseId, documentIds },
          timestamp: new Date(),
        },
      ]);
    }

    const adapterConfig = agent.adapterConfig as Record<string, unknown>;
    const adapter = AdapterFactory.create(agent.adapterType, adapterConfig);

    await adapter.connect();
    try {
      result = await adapter.execute(context);
    } finally {
      await adapter.disconnect();
    }

    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();

    const knowledgeMeta = knowledgeCtx
      ? {
          kb: {
            totalChunks: knowledgeCtx.totalChunks,
            totalTokens: knowledgeCtx.totalTokens,
            documentIds: [...new Set(knowledgeCtx.chunks.map((c) => c.documentId))],
            cached: !!knowledgeCtx.cachedAt,
          },
        }
      : {};

    await db
      .update(pulses)
      .set({
        status: result.success ? "completed" : "failed",
        finishedAt,
        durationMs,
        errorMessage: result.error ?? null,
        metadata: { ...(opts.metadata ?? {}), output: result.output, ...knowledgeMeta },
      })
      .where(eq(pulses.id, pulseId));

    await db.insert(pulseMetrics).values({
      pulseId,
      agentId: agent.id,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      latencyMs: result.latencyMs,
      cost: String(result.costCents / 100),
    });

    await db.insert(agentCosts).values({
      agentId: agent.id,
      pulseId,
      model: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costCents: result.costCents,
    });

    if (result.costCents > 0) {
      await trackSpend(agent.id, result.costCents);
    }

    await addPulseLog(
      pulseId,
      result.success ? "info" : "warn",
      result.success
        ? `Pulse completed in ${durationMs}ms (${result.tokensIn + result.tokensOut} tokens)`
        : `Pulse failed: ${result.error}`,
    );

    await db
      .update(agents)
      .set({ status: "idle", updatedAt: new Date() })
      .where(eq(agents.id, agent.id));

    return result;
  } catch (err) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const apiErr = mapAdapterError(err, agent.adapterType);

    await db
      .update(pulses)
      .set({
        status: apiErr.status === 504 ? "timeout" : "failed",
        finishedAt,
        durationMs,
        errorMessage: apiErr.message,
      })
      .where(eq(pulses.id, pulseId));

    await addPulseLog(pulseId, "error", apiErr.message);

    await db
      .update(agents)
      .set({ status: "idle", updatedAt: new Date() })
      .where(eq(agents.id, agent.id));

    log.error({ err, pulseId, agentId: agent.id }, "pulse execution error");
    throw apiErr;
  }
}

export async function cancelPulse(pulseId: string) {
  const db = getDatabase();

  const [pulse] = await db
    .select()
    .from(pulses)
    .where(eq(pulses.id, pulseId))
    .limit(1);

  if (!pulse) {
    throw ApiError.notFound("NOT_FOUND", "Pulse run not found");
  }

  if (pulse.status !== "pending" && pulse.status !== "running") {
    throw ApiError.badRequest("VALIDATION_ERROR", `Cannot cancel pulse in '${pulse.status}' status`);
  }

  const adapterConfig = await getAgentAdapterConfig(pulse.agentId);
  if (pulse.status === "running" && adapterConfig) {
    try {
      const adapter = AdapterFactory.create(adapterConfig.type, adapterConfig.config);
      await adapter.cancel(pulseId);
    } catch (err) {
      log.warn({ err, pulseId }, "adapter cancel failed, marking cancelled anyway");
    }
  }

  const [updated] = await db
    .update(pulses)
    .set({
      status: "cancelled",
      finishedAt: new Date(),
      durationMs: pulse.startedAt
        ? new Date().getTime() - new Date(pulse.startedAt).getTime()
        : 0,
    })
    .where(eq(pulses.id, pulseId))
    .returning();

  await addPulseLog(pulseId, "warn", "Pulse cancelled by user");

  await db
    .update(agents)
    .set({ status: "idle", updatedAt: new Date() })
    .where(eq(agents.id, pulse.agentId));

  return updated!;
}

export async function getPulseRun(pulseId: string) {
  const db = getDatabase();
  const [pulse] = await db
    .select()
    .from(pulses)
    .where(eq(pulses.id, pulseId))
    .limit(1);

  if (!pulse) {
    throw ApiError.notFound("NOT_FOUND", "Pulse run not found");
  }
  return pulse;
}

export async function getPulseRunLogs(pulseId: string) {
  const db = getDatabase();

  const [pulse] = await db
    .select({ id: pulses.id })
    .from(pulses)
    .where(eq(pulses.id, pulseId))
    .limit(1);

  if (!pulse) {
    throw ApiError.notFound("NOT_FOUND", "Pulse run not found");
  }

  return db
    .select()
    .from(pulseLogs)
    .where(eq(pulseLogs.pulseId, pulseId))
    .orderBy(pulseLogs.createdAt);
}

export async function getAgentPulseRuns(
  agentId: string,
  opts?: { status?: string; limit?: number; offset?: number },
) {
  const db = getDatabase();

  const conditions = [eq(pulses.agentId, agentId)];
  if (opts?.status) {
    conditions.push(eq(pulses.status, opts.status));
  }

  const rows = await db
    .select()
    .from(pulses)
    .where(and(...conditions))
    .orderBy(desc(pulses.createdAt))
    .limit(opts?.limit ?? 50)
    .offset(opts?.offset ?? 0);

  return rows;
}

export async function registerSchedule(
  agentId: string,
  organisationId: string,
  intervalSec: number,
) {
  await unregisterSchedule(agentId);

  let handle: ScheduleHandle;

  try {
    const { getBullConnection, QUEUE_NAMES, createQueue } = await import("../workers/index.js");
    const connection = getBullConnection();
    if (connection) {
      const queue = createQueue(QUEUE_NAMES.PULSE, connection);
      await queue.upsertJobScheduler(
        `pulse-agent-${agentId}`,
        { every: intervalSec * 1000 },
        { name: "pulse-schedule", data: { agentId, organisationId } },
      );
      handle = { agentId, intervalSec, bullmq: true };
      activeSchedules.set(agentId, handle);
      log.info({ agentId, intervalSec, backend: "bullmq" }, "schedule registered");
      return;
    }
  } catch {
    // fall through to setInterval
  }

  const timer = setInterval(() => {
    triggerPulse({
      agentId,
      organisationId,
      trigger: "schedule",
    }).catch((err) => {
      log.error({ err, agentId }, "scheduled pulse trigger failed");
    });
  }, intervalSec * 1000);

  handle = { agentId, intervalSec, timer };
  activeSchedules.set(agentId, handle);
  log.info({ agentId, intervalSec, backend: "setInterval" }, "schedule registered");
}

export async function unregisterSchedule(agentId: string) {
  const existing = activeSchedules.get(agentId);
  if (!existing) return;

  if (existing.timer) {
    clearInterval(existing.timer);
  }

  if (existing.bullmq) {
    try {
      const { getBullConnection, QUEUE_NAMES, createQueue } = await import("../workers/index.js");
      const connection = getBullConnection();
      if (connection) {
        const queue = createQueue(QUEUE_NAMES.PULSE, connection);
        await queue.removeJobScheduler(`pulse-agent-${agentId}`);
      }
    } catch {
      // best-effort cleanup
    }
  }

  activeSchedules.delete(agentId);
  log.info({ agentId }, "schedule unregistered");
}

export function getActiveSchedules() {
  return Array.from(activeSchedules.entries()).map(([id, h]) => ({
    agentId: id,
    intervalSec: h.intervalSec,
  }));
}

export async function triggerByEvent(
  agentId: string,
  organisationId: string,
  eventType: string,
  eventPayload: Record<string, unknown>,
) {
  return triggerPulse({
    agentId,
    organisationId,
    trigger: "event",
    metadata: { eventType, ...eventPayload },
  });
}

export async function triggerByMention(
  agentId: string,
  organisationId: string,
  mentionContext: { mentionedBy: string; message: string; missionId?: string },
) {
  return triggerPulse({
    agentId,
    organisationId,
    trigger: "mention",
    missionId: mentionContext.missionId,
    metadata: {
      mentionedBy: mentionContext.mentionedBy,
      message: mentionContext.message,
    },
  });
}

export async function triggerByWebhook(
  agentId: string,
  organisationId: string,
  webhookPayload: Record<string, unknown>,
) {
  return triggerPulse({
    agentId,
    organisationId,
    trigger: "webhook",
    metadata: webhookPayload,
  });
}

async function executeSimulationPulse(
  pulseId: string,
  agent: typeof agents.$inferSelect,
  opts: TriggerOptions,
) {
  const db = getDatabase();
  const startedAt = new Date();

  await db
    .update(pulses)
    .set({ status: "running", startedAt })
    .where(eq(pulses.id, pulseId));

  await addPulseLog(pulseId, "info", "[SIMULATION] Dry-run execution started");

  try {
    const simConfig = await getSimulationConfig(opts.organisationId);
    const env = getEnv();
    const context: PulseContext = {
      runId: pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      trigger: opts.trigger,
      apiEndpoint: `http://localhost:${env.PORT ?? 3001}/api/v1`,
      apiToken: "",
      environment: {},
      simulation: true,
    };

    if (opts.missionId) {
      const { missions } = await import("@orchestrix/db");
      const [mission] = await db
        .select()
        .from(missions)
        .where(eq(missions.id, opts.missionId))
        .limit(1);
      if (mission) {
        context.mission = {
          id: mission.id,
          title: mission.title,
          description: mission.description,
          status: mission.status,
          priority: mission.priority,
        };
      }
    }

    const knowledgeCtx = await resolveKnowledgeContext({
      agentId: agent.id,
      organisationId: opts.organisationId,
      missionId: opts.missionId,
      missionTitle: context.mission?.title,
      missionDescription: context.mission?.description,
    });
    if (knowledgeCtx) {
      context.knowledge = knowledgeCtx;
      await addPulseLog(pulseId, "info", `[SIMULATION] KB context resolved: ${knowledgeCtx.totalChunks} chunks (${knowledgeCtx.totalTokens} tokens)`);
    }

    const adapterConfig = agent.adapterConfig as Record<string, unknown>;
    const realAdapter = AdapterFactory.create(agent.adapterType, adapterConfig);
    const simAdapter = new SimulationAdapter(realAdapter, {
      mockResponses: simConfig.mockAdapterResponses,
      captureContext: simConfig.captureOutputs,
      estimatedLatencyMs: simConfig.maxSimulationDurationMs,
    });

    await simAdapter.connect();
    let result: PulseResult;
    try {
      result = await simAdapter.execute(context);
    } finally {
      await simAdapter.disconnect();
    }

    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();

    await db
      .update(pulses)
      .set({
        status: result.success ? "completed" : "failed",
        finishedAt,
        durationMs,
        errorMessage: result.error ?? null,
        metadata: { ...(opts.metadata ?? {}), output: result.output, simulation: true },
      })
      .where(eq(pulses.id, pulseId));

    await db.insert(simulationResults).values({
      pulseId,
      organisationId: opts.organisationId,
      agentId: agent.id,
      adapterType: agent.adapterType,
      capturedOutput: result as unknown as Record<string, unknown>,
      capturedCalls: simAdapter.getCapturedCalls() as unknown as Record<string, unknown>[],
      contextSnapshot: context as unknown as Record<string, unknown>,
      estimatedTokensIn: result.tokensIn,
      estimatedTokensOut: result.tokensOut,
      estimatedCostCents: result.costCents,
    });

    await addPulseLog(
      pulseId,
      "info",
      `[SIMULATION] Dry-run completed in ${durationMs}ms — estimated ${result.tokensIn + result.tokensOut} tokens, $${(result.costCents / 100).toFixed(4)} cost`,
    );

    return result;
  } catch (err) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const apiErr = mapAdapterError(err, agent.adapterType);

    await db
      .update(pulses)
      .set({
        status: "failed",
        finishedAt,
        durationMs,
        errorMessage: `[SIMULATION] ${apiErr.message}`,
      })
      .where(eq(pulses.id, pulseId));

    await addPulseLog(pulseId, "error", `[SIMULATION] ${apiErr.message}`);
    log.error({ err, pulseId, agentId: agent.id }, "simulation pulse execution error");
    throw apiErr;
  }
}

export async function getSimulationResult(pulseId: string) {
  const db = getDatabase();
  const [result] = await db
    .select()
    .from(simulationResults)
    .where(eq(simulationResults.pulseId, pulseId))
    .limit(1);

  if (!result) {
    throw ApiError.notFound("NOT_FOUND", "Simulation result not found");
  }
  return result;
}

export async function getAgentSimulations(
  agentId: string,
  opts?: { limit?: number; offset?: number },
) {
  const db = getDatabase();
  return db
    .select()
    .from(simulationResults)
    .where(eq(simulationResults.agentId, agentId))
    .orderBy(desc(simulationResults.createdAt))
    .limit(opts?.limit ?? 50)
    .offset(opts?.offset ?? 0);
}

export async function compareSimulationWithReal(
  simulationPulseId: string,
  realPulseId: string,
): Promise<SimulationDiff> {
  const db = getDatabase();

  const [simResult] = await db
    .select()
    .from(simulationResults)
    .where(eq(simulationResults.pulseId, simulationPulseId))
    .limit(1);

  if (!simResult) {
    throw ApiError.notFound("NOT_FOUND", "Simulation result not found");
  }

  const [realPulse] = await db
    .select()
    .from(pulses)
    .where(and(eq(pulses.id, realPulseId), eq(pulses.simulation, false)))
    .limit(1);

  if (!realPulse) {
    throw ApiError.notFound("NOT_FOUND", "Real pulse run not found");
  }

  const [realMetrics] = await db
    .select()
    .from(pulseMetrics)
    .where(eq(pulseMetrics.pulseId, realPulseId))
    .limit(1);

  const capturedOutput = simResult.capturedOutput as Record<string, unknown>;
  const realMeta = realPulse.metadata as Record<string, unknown> | null;

  const differences: string[] = [];
  const simOutput = (capturedOutput?.output as string) ?? "";
  const realOutput = (realMeta?.output as string) ?? "";

  if (simOutput !== realOutput) {
    differences.push("output_mismatch");
  }
  if ((capturedOutput?.success as boolean) !== (realPulse.status === "completed")) {
    differences.push("status_mismatch");
  }

  const diff: SimulationDiff = {
    pulseId: simulationPulseId,
    comparisonPulseId: realPulseId,
    outputDiff: {
      matched: differences.length === 0,
      simulatedOutput: simOutput,
      realOutput: realOutput,
      differences,
    },
    metricsDiff: {
      tokensInDelta: simResult.estimatedTokensIn - (realMetrics?.tokensIn ?? 0),
      tokensOutDelta: simResult.estimatedTokensOut - (realMetrics?.tokensOut ?? 0),
      costDelta: simResult.estimatedCostCents - (realMetrics ? Number(realMetrics.cost) * 100 : 0),
      latencyDelta: (realPulse.durationMs ?? 0) - (realPulse.durationMs ?? 0),
    },
    statusMatch: (capturedOutput?.success as boolean) === (realPulse.status === "completed"),
  };

  await db
    .update(simulationResults)
    .set({
      comparisonPulseId: realPulseId,
      diffResult: diff as unknown as Record<string, unknown>,
    })
    .where(eq(simulationResults.id, simResult.id));

  return diff;
}

export async function getSimulationConfig(organisationId: string): Promise<SimulationConfig> {
  const db = getDatabase();
  const [org] = await db
    .select({ settings: organisations.settings })
    .from(organisations)
    .where(eq(organisations.id, organisationId))
    .limit(1);

  if (!org) return { ...DEFAULT_SIMULATION_CONFIG };

  const settings = org.settings as Record<string, unknown> | null;
  const simSettings = settings?.simulation as Partial<SimulationConfig> | undefined;

  return { ...DEFAULT_SIMULATION_CONFIG, ...simSettings };
}

export async function updateSimulationConfig(
  organisationId: string,
  config: Partial<SimulationConfig>,
) {
  const db = getDatabase();
  const current = await getSimulationConfig(organisationId);
  const merged = { ...current, ...config };

  const [org] = await db
    .select({ settings: organisations.settings })
    .from(organisations)
    .where(eq(organisations.id, organisationId))
    .limit(1);

  if (!org) {
    throw ApiError.notFound("NOT_FOUND", "Organisation not found");
  }

  const settings = (org.settings as Record<string, unknown>) ?? {};
  settings.simulation = merged;

  await db
    .update(organisations)
    .set({ settings, updatedAt: new Date() })
    .where(eq(organisations.id, organisationId));

  return merged;
}

async function resolveSimulationMode(opts: TriggerOptions): Promise<boolean> {
  if (opts.dryRun === true) return true;
  if (opts.dryRun === false) return false;

  const simConfig = await getSimulationConfig(opts.organisationId);
  if (!simConfig.enabled) return false;

  return simConfig.defaultDryRun && simConfig.allowedTriggers.includes(opts.trigger);
}

async function addPulseLog(
  pulseId: string,
  level: "info" | "warn" | "error",
  message: string,
  metadata?: Record<string, unknown>,
) {
  const db = getDatabase();
  await db.insert(pulseLogs).values({ pulseId, level, message, metadata });
}

async function getAgentAdapterConfig(agentId: string) {
  const db = getDatabase();
  const [agent] = await db
    .select({
      adapterType: agents.adapterType,
      adapterConfig: agents.adapterConfig,
    })
    .from(agents)
    .where(eq(agents.id, agentId))
    .limit(1);

  if (!agent) return null;
  return {
    type: agent.adapterType,
    config: agent.adapterConfig as Record<string, unknown>,
  };
}
