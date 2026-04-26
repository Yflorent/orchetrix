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
  missionComments,
} from "@orchestrix/db";
import { getSecret } from "./vault.js";
import type { PulseTrigger, PulseContext, PulseResult, SimulationConfig, SimulationDiff } from "@orchestrix/shared";
import { AdapterFactory } from "../adapters/adapter.factory.js";
import { SimulationAdapter } from "../adapters/simulation.adapter.js";
import { mapAdapterError } from "../adapters/adapter.utils.js";
import { trackSpend, checkBudget, evaluateBudget } from "./budget.js";
import { emitBudgetUpdate, emitBudgetAlert, emitPulseUpdate, emitMissionUpdate, emitAgentUpdate, emitPulseLogChunk } from "../realtime/socket-server.js";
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
  organisationId?: string;
  trigger: PulseTrigger;
  missionId?: string;
  config?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  dryRun?: boolean;
}

type ResolvedTriggerOptions = TriggerOptions & { organisationId: string };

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

  // Fall back to the agent's org when the caller didn't supply one
  // (e.g. dev bypass JWT without organisationId claim).
  const organisationId = opts.organisationId ?? agent.organisationId;
  const resolvedOpts: ResolvedTriggerOptions = { ...opts, organisationId };

  const isDryRun = await resolveSimulationMode(resolvedOpts);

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
      organisationId: organisationId,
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

  emitPulseUpdate(organisationId, {
    pulseId: pulse!.id,
    agentId: opts.agentId,
    organisationId,
    missionId: opts.missionId ?? null,
    status: "pending",
    finishedAt: null,
  });

  if (isDryRun) {
    executeSimulationPulse(pulse!.id, agent, resolvedOpts).catch((err) => {
      log.error({ err, pulseId: pulse!.id }, "simulation pulse execution failed");
    });
  } else {
    executePulse(pulse!.id, agent, resolvedOpts).catch((err) => {
      log.error({ err, pulseId: pulse!.id }, "pulse execution failed");
    });
  }

  return pulse!;
}

/**
 * Finds the most recent successful pulse on the same (agent, mission) pair
 * with a stored session id — used to seed `--resume` on the next CLI call.
 * Excludes the current pulse (its row exists but has no session yet).
 */
async function findResumableSessionId(
  agentId: string,
  missionId: string | null,
  currentPulseId: string,
): Promise<string | null> {
  const db = getDatabase();
  const conditions = [
    eq(pulses.agentId, agentId),
    eq(pulses.status, "completed"),
    sql`${pulses.sessionId} IS NOT NULL`,
    sql`${pulses.id} != ${currentPulseId}`,
  ];
  if (missionId) {
    conditions.push(eq(pulses.missionId, missionId));
  } else {
    conditions.push(sql`${pulses.missionId} IS NULL`);
  }
  const [row] = await db
    .select({ sessionId: pulses.sessionId })
    .from(pulses)
    .where(and(...conditions))
    .orderBy(desc(pulses.createdAt))
    .limit(1);
  return row?.sessionId ?? null;
}

/**
 * Moves a mission from backlog/todo to in_progress when a pulse picks it up.
 * Leaves missions that are already in_review/done/cancelled alone — the user
 * has already taken an action on those and we don't want to overwrite it.
 */
async function autoTransitionMissionToInProgress(missionId: string, organisationId: string): Promise<void> {
  const db = getDatabase();
  const { missions } = await import("@orchestrix/db");
  const [current] = await db
    .select({ status: missions.status, startedAt: missions.startedAt })
    .from(missions)
    .where(eq(missions.id, missionId))
    .limit(1);
  if (!current) return;
  if (current.status !== "backlog" && current.status !== "todo") return;

  const now = new Date();
  await db
    .update(missions)
    .set({
      status: "in_progress",
      startedAt: current.startedAt ?? now,
      updatedAt: now,
    })
    .where(eq(missions.id, missionId));

  emitMissionUpdate(organisationId, {
    missionId,
    organisationId,
    status: "in_progress",
  });
}

const REPORT_COMMENT_MAX_LEN = 4000;

/**
 * Posts the agent's pulse output as a mission comment so the user sees the
 * report inline with other comments. Long outputs are truncated with a
 * footer pointing to the pulse detail for the full transcript.
 */
async function postAgentReportComment(input: {
  missionId: string;
  agentId: string;
  pulseId: string;
  output: string;
}): Promise<void> {
  const db = getDatabase();
  const trimmed = input.output.trim();
  if (trimmed.length === 0) return;

  const truncated =
    trimmed.length > REPORT_COMMENT_MAX_LEN
      ? `${trimmed.slice(0, REPORT_COMMENT_MAX_LEN)}\n\n…[tronqué — voir le pulse ${input.pulseId.slice(0, 8)} pour le transcript complet]`
      : trimmed;

  const body = `**Compte-rendu du pulse** (\`${input.pulseId.slice(0, 8)}\`)\n\n${truncated}`;

  await db.insert(missionComments).values({
    missionId: input.missionId,
    authorAgentId: input.agentId,
    authorUserId: null,
    body,
  });
}

async function executePulse(
  pulseId: string,
  agent: typeof agents.$inferSelect,
  opts: ResolvedTriggerOptions,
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

  emitAgentUpdate(opts.organisationId, {
    agentId: agent.id,
    organisationId: opts.organisationId,
    status: "working",
    lastPulseAt: startedAt.toISOString(),
  });

  await addPulseLog(pulseId, "info", "Pulse execution started");

  emitPulseUpdate(opts.organisationId, {
    pulseId,
    agentId: agent.id,
    organisationId: opts.organisationId,
    missionId: opts.missionId ?? null,
    status: "running",
    finishedAt: null,
  });

  // Auto-transition mission to in_progress when it's just picked up by an
  // agent. Skips missions already past that stage to avoid resurrecting
  // things the user has moved to review/done/cancelled manually.
  if (opts.missionId) {
    await autoTransitionMissionToInProgress(opts.missionId, opts.organisationId).catch((err) => {
      log.warn({ err, missionId: opts.missionId }, "mission auto-transition failed");
    });
  }

  let result: PulseResult | undefined;
  try {
    const budgetStatus = await checkBudget(agent.id);
    if (budgetStatus.isPaused) {
      throw ApiError.badRequest("AGENT_BUDGET_EXCEEDED", "Budget exceeded during execution");
    }

    const budgetDecision = await evaluateBudget(agent.id, opts.organisationId, agent.adapterType);
    if (budgetDecision.action === "require_approval") {
      const failedAt = new Date();
      await db
        .update(pulses)
        .set({ status: "failed", finishedAt: failedAt, errorMessage: budgetDecision.reason })
        .where(eq(pulses.id, pulseId));
      await addPulseLog(pulseId, "warn", `Pulse blocked: ${budgetDecision.reason}`);
      await db
        .update(agents)
        .set({ status: "idle", updatedAt: new Date() })
        .where(eq(agents.id, agent.id));
      emitAgentUpdate(opts.organisationId, {
        agentId: agent.id,
        organisationId: opts.organisationId,
        status: "idle",
      });
      emitPulseUpdate(opts.organisationId, {
        pulseId,
        agentId: agent.id,
        organisationId: opts.organisationId,
        missionId: opts.missionId ?? null,
        status: "failed",
        finishedAt: failedAt.toISOString(),
      });
      return;
    }

    let downgradedFrom: string | undefined;
    if (budgetDecision.action === "downgrade") {
      downgradedFrom = (agent.adapterConfig as Record<string, unknown>).model as string;
      await addPulseLog(pulseId, "info", `Model downgraded from ${downgradedFrom} to ${budgetDecision.downgradeModel} (${budgetDecision.reason})`);
    }

    const env = getEnv();
    const metaPrompt = typeof opts.metadata?.prompt === "string" ? (opts.metadata.prompt as string) : undefined;
    const resumeSessionId = await findResumableSessionId(agent.id, opts.missionId ?? null, pulseId);
    if (resumeSessionId) {
      await addPulseLog(pulseId, "info", `Resuming CLI session ${resumeSessionId.slice(0, 16)}…`);
    }
    const context: PulseContext = {
      runId: pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      trigger: opts.trigger,
      apiEndpoint: `http://localhost:${env.PORT ?? 3001}/api/v1`,
      apiToken: "",
      environment: {},
      prompt: metaPrompt,
      resumeSessionId,
      onLog: (stream, chunk) => {
        emitPulseLogChunk(opts.organisationId, {
          pulseId,
          stream,
          chunk,
          at: new Date().toISOString(),
        });
      },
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

    if (!context.mission && !context.prompt) {
      await addPulseLog(pulseId, "warn", "Pulse has no task: no mission attached and no prompt provided");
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

    const resolved = await resolveAdapterCredentials(
      {
        adapterType: agent.adapterType,
        adapterConfig: agent.adapterConfig,
        organisationId: agent.organisationId,
      },
      env,
    );
    const resolvedType = resolved.type;
    const adapterConfig = budgetDecision.action === "downgrade" && budgetDecision.downgradeModel
      ? { ...resolved.config, model: budgetDecision.downgradeModel }
      : resolved.config;
    if (resolvedType !== agent.adapterType) {
      await addPulseLog(
        pulseId,
        "info",
        `Using org-level ${resolvedType} credentials (agent adapter: ${agent.adapterType})`,
      );
    }
    const adapter = AdapterFactory.create(resolvedType, adapterConfig);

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

    const finalStatus = result.success ? "completed" : "failed";
    await db
      .update(pulses)
      .set({
        status: finalStatus,
        finishedAt,
        durationMs,
        errorMessage: result.error ?? null,
        sessionId: result.sessionId ?? null,
        billingType: result.billingType ?? null,
        metadata: { ...(opts.metadata ?? {}), output: result.output, ...knowledgeMeta },
      })
      .where(eq(pulses.id, pulseId));

    emitPulseUpdate(opts.organisationId, {
      pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      missionId: opts.missionId ?? null,
      status: finalStatus,
      finishedAt: finishedAt.toISOString(),
    });
    if (opts.missionId) {
      emitMissionUpdate(opts.organisationId, {
        missionId: opts.missionId,
        organisationId: opts.organisationId,
      });
      // On success, post the agent's output as a mission comment so it
      // appears in the timeline alongside human comments. Truncated to keep
      // the comment readable; full output stays in pulses.metadata.output.
      if (result.success && result.output && result.output.trim().length > 0) {
        await postAgentReportComment({
          missionId: opts.missionId,
          agentId: agent.id,
          pulseId,
          output: result.output,
        }).catch((err) => {
          log.warn({ err, missionId: opts.missionId }, "failed to post agent report comment");
        });
      }
    }

    await db.insert(pulseMetrics).values({
      pulseId,
      agentId: agent.id,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      latencyMs: result.latencyMs,
      cost: String(result.costCents / 100),
      downgradedFrom: downgradedFrom ?? null,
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
      const spendResult = await trackSpend(agent.id, result.costCents);
      emitBudgetUpdate(opts.organisationId, {
        orgId: opts.organisationId,
        spentCents: spendResult.orgBudget.spentCents,
        monthlyCents: spendResult.orgBudget.monthlyCents,
        percentUsed: spendResult.orgPercentUsed,
        period: spendResult.orgBudget.period,
      });
      for (const alert of spendResult.alerts) {
        emitBudgetAlert(opts.organisationId, alert);
      }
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

    emitAgentUpdate(opts.organisationId, {
      agentId: agent.id,
      organisationId: opts.organisationId,
      status: "idle",
    });

    return result;
  } catch (err) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const apiErr = mapAdapterError(err, agent.adapterType);
    const failStatus = apiErr.status === 504 ? "timeout" : "failed";

    await db
      .update(pulses)
      .set({
        status: failStatus,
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

    emitAgentUpdate(opts.organisationId, {
      agentId: agent.id,
      organisationId: opts.organisationId,
      status: "idle",
    });

    emitPulseUpdate(opts.organisationId, {
      pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      missionId: opts.missionId ?? null,
      status: failStatus,
      finishedAt: finishedAt.toISOString(),
    });
    if (opts.missionId) {
      emitMissionUpdate(opts.organisationId, {
        missionId: opts.missionId,
        organisationId: opts.organisationId,
      });
    }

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

  const cancelledAt = new Date();
  const [updated] = await db
    .update(pulses)
    .set({
      status: "cancelled",
      finishedAt: cancelledAt,
      durationMs: pulse.startedAt
        ? cancelledAt.getTime() - new Date(pulse.startedAt).getTime()
        : 0,
    })
    .where(eq(pulses.id, pulseId))
    .returning();

  await addPulseLog(pulseId, "warn", "Pulse cancelled by user");

  await db
    .update(agents)
    .set({ status: "idle", updatedAt: new Date() })
    .where(eq(agents.id, pulse.agentId));

  emitAgentUpdate(pulse.organisationId, {
    agentId: pulse.agentId,
    organisationId: pulse.organisationId,
    status: "idle",
  });

  emitPulseUpdate(pulse.organisationId, {
    pulseId,
    agentId: pulse.agentId,
    organisationId: pulse.organisationId,
    missionId: pulse.missionId ?? null,
    status: "cancelled",
    finishedAt: cancelledAt.toISOString(),
  });
  if (pulse.missionId) {
    emitMissionUpdate(pulse.organisationId, {
      missionId: pulse.missionId,
      organisationId: pulse.organisationId,
    });
  }

  return updated!;
}

export async function getPulseRun(pulseId: string) {
  const db = getDatabase();
  const [row] = await db
    .select({
      pulse: pulses,
      tokensIn: pulseMetrics.tokensIn,
      tokensOut: pulseMetrics.tokensOut,
      latencyMs: pulseMetrics.latencyMs,
      cost: pulseMetrics.cost,
    })
    .from(pulses)
    .leftJoin(pulseMetrics, eq(pulses.id, pulseMetrics.pulseId))
    .where(eq(pulses.id, pulseId))
    .limit(1);

  if (!row) {
    throw ApiError.notFound("NOT_FOUND", "Pulse run not found");
  }
  return {
    ...row.pulse,
    tokensIn: row.tokensIn ?? 0,
    tokensOut: row.tokensOut ?? 0,
    latencyMs: row.latencyMs ?? null,
    cost: Number(row.cost ?? 0),
  };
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
  opts: ResolvedTriggerOptions,
) {
  const db = getDatabase();
  const startedAt = new Date();

  await db
    .update(pulses)
    .set({ status: "running", startedAt })
    .where(eq(pulses.id, pulseId));

  await addPulseLog(pulseId, "info", "[SIMULATION] Dry-run execution started");

  emitPulseUpdate(opts.organisationId, {
    pulseId,
    agentId: agent.id,
    organisationId: opts.organisationId,
    missionId: opts.missionId ?? null,
    status: "running",
    finishedAt: null,
  });

  try {
    const simConfig = await getSimulationConfig(opts.organisationId);
    const env = getEnv();
    const metaPromptSim = typeof opts.metadata?.prompt === "string" ? (opts.metadata.prompt as string) : undefined;
    const context: PulseContext = {
      runId: pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      trigger: opts.trigger,
      apiEndpoint: `http://localhost:${env.PORT ?? 3001}/api/v1`,
      apiToken: "",
      environment: {},
      simulation: true,
      prompt: metaPromptSim,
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

    const resolved = await resolveAdapterCredentials(
      {
        adapterType: agent.adapterType,
        adapterConfig: agent.adapterConfig,
        organisationId: agent.organisationId,
      },
      getEnv(),
    );
    const realAdapter = AdapterFactory.create(resolved.type, resolved.config);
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

    const simFinalStatus = result.success ? "completed" : "failed";
    await db
      .update(pulses)
      .set({
        status: simFinalStatus,
        finishedAt,
        durationMs,
        errorMessage: result.error ?? null,
        metadata: { ...(opts.metadata ?? {}), output: result.output, simulation: true },
      })
      .where(eq(pulses.id, pulseId));

    emitPulseUpdate(opts.organisationId, {
      pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      missionId: opts.missionId ?? null,
      status: simFinalStatus,
      finishedAt: finishedAt.toISOString(),
    });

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
    emitPulseUpdate(opts.organisationId, {
      pulseId,
      agentId: agent.id,
      organisationId: opts.organisationId,
      missionId: opts.missionId ?? null,
      status: "failed",
      finishedAt: finishedAt.toISOString(),
    });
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

async function resolveSimulationMode(opts: ResolvedTriggerOptions): Promise<boolean> {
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

/**
 * Adapter type ↔ vault provider slug used in the /settings/api-keys endpoints.
 * "mock" and "http" don't need credentials.
 */
const ADAPTER_TO_PROVIDER: Record<string, "anthropic" | "openai" | "google"> = {
  claude: "anthropic",
  codex: "openai",
  gemini: "google",
};

const PROVIDER_TO_ADAPTER: Record<string, "claude" | "codex" | "gemini"> = {
  anthropic: "claude",
  openai: "codex",
  google: "gemini",
};

const DEFAULT_MODEL_FOR_PROVIDER: Record<string, string> = {
  anthropic: "claude-sonnet-4-20250514",
  openai: "gpt-4o",
  google: "gemini-2.0-flash",
};

interface ResolvedAdapter {
  type: string;
  config: Record<string, unknown>;
}

/**
 * Resolves the adapter type + credentials for a pulse run, in precedence order:
 *
 *  1. Agent's own adapterConfig.apiKey (explicit per-agent override)
 *  2. Org vault key matching the agent's current adapterType
 *  3. Org preferred provider (settings.llm.preferred) — SWAPS the adapter type
 *     to match the available key, so a mock/claude agent can still run on
 *     OpenAI if that's what the org has configured
 *  4. Any other provider with a vault key registered in /settings/api-keys
 *  5. Environment variables (last-resort fallback)
 *  6. Return agent's original config untouched (will likely 401 downstream)
 */
async function resolveAdapterCredentials(
  agent: { adapterType: string; adapterConfig: unknown; organisationId: string },
  env: ReturnType<typeof getEnv>,
): Promise<ResolvedAdapter> {
  const baseConfig = (agent.adapterConfig as Record<string, unknown>) ?? {};

  // Preload org settings — used both for CLI-mode detection and for the
  // preferred-provider fallback further down. Cheap single query.
  const db = getDatabase();
  const [orgRow] = await db
    .select({ settings: organisations.settings })
    .from(organisations)
    .where(eq(organisations.id, agent.organisationId))
    .limit(1);
  const orgSettings = (orgRow?.settings as Record<string, unknown>) ?? {};
  const llm = orgSettings.llm as {
    preferred?: string;
    model?: string;
    useClaudeCli?: boolean;
    useCodexCli?: boolean;
    useGeminiCli?: boolean;
  } | undefined;

  // CLI mode wins per provider: user explicitly opted into subscription-
  // backed execution, so we bypass vault keys entirely for that family.
  if (llm?.useClaudeCli && (agent.adapterType === "claude" || agent.adapterType === "claude-cli")) {
    return {
      type: "claude-cli",
      config: {
        ...baseConfig,
        apiKey: undefined,
        model: typeof baseConfig.model === "string" ? baseConfig.model : llm.model,
      },
    };
  }
  if (llm?.useCodexCli && (agent.adapterType === "codex" || agent.adapterType === "codex-cli")) {
    return {
      type: "codex-cli",
      config: {
        ...baseConfig,
        apiKey: undefined,
        model: typeof baseConfig.model === "string" ? baseConfig.model : llm.model,
      },
    };
  }
  if (llm?.useGeminiCli && (agent.adapterType === "gemini" || agent.adapterType === "gemini-cli")) {
    return {
      type: "gemini-cli",
      config: {
        ...baseConfig,
        apiKey: undefined,
        model: typeof baseConfig.model === "string" ? baseConfig.model : llm.model,
      },
    };
  }

  // 1. Agent-level key wins unconditionally (except CLI mode above).
  if (baseConfig.apiKey) {
    return { type: agent.adapterType, config: baseConfig };
  }

  if (
    agent.adapterType === "mock" ||
    agent.adapterType === "http" ||
    agent.adapterType === "claude-cli" ||
    agent.adapterType === "codex-cli" ||
    agent.adapterType === "gemini-cli"
  ) {
    return { type: agent.adapterType, config: baseConfig };
  }

  // 2. Vault key for this adapter's provider.
  const provider = ADAPTER_TO_PROVIDER[agent.adapterType];
  if (provider) {
    // For Anthropic, an OAuth token (stored under `anthropic-oauth`) takes
    // precedence when present — it requires a different auth header scheme
    // that only the Claude adapter understands via the `authType` flag.
    if (provider === "anthropic") {
      const oauth = await getSecret(agent.organisationId, "api-keys", "anthropic-oauth").catch(() => null);
      if (oauth) {
        return {
          type: agent.adapterType,
          config: {
            ...baseConfig,
            apiKey: oauth,
            authType: "oauth",
            model: baseConfig.model ?? DEFAULT_MODEL_FOR_PROVIDER[provider],
          },
        };
      }
    }
    const key = await getSecret(agent.organisationId, "api-keys", provider).catch(() => null);
    if (key) {
      return {
        type: agent.adapterType,
        config: {
          ...baseConfig,
          apiKey: key,
          model: baseConfig.model ?? DEFAULT_MODEL_FOR_PROVIDER[provider],
        },
      };
    }
  }

  // 3. Org-preferred provider from settings.llm (already preloaded above).
  if (llm?.preferred) {
    if (llm.preferred === "anthropic") {
      const oauth = await getSecret(agent.organisationId, "api-keys", "anthropic-oauth").catch(() => null);
      if (oauth) {
        return {
          type: "claude",
          config: {
            ...baseConfig,
            apiKey: oauth,
            authType: "oauth",
            model: llm.model ?? DEFAULT_MODEL_FOR_PROVIDER.anthropic,
          },
        };
      }
    }
    const prefKey = await getSecret(agent.organisationId, "api-keys", llm.preferred).catch(() => null);
    if (prefKey) {
      const swappedType = PROVIDER_TO_ADAPTER[llm.preferred];
      if (swappedType) {
        return {
          type: swappedType,
          config: {
            ...baseConfig,
            apiKey: prefKey,
            model: llm.model ?? DEFAULT_MODEL_FOR_PROVIDER[llm.preferred],
          },
        };
      }
    }
  }

  // 4. Any other provider with a key in the vault.
  for (const fallback of ["anthropic", "openai", "google"] as const) {
    if (fallback === provider || fallback === llm?.preferred) continue;
    if (fallback === "anthropic") {
      const oauth = await getSecret(agent.organisationId, "api-keys", "anthropic-oauth").catch(() => null);
      if (oauth) {
        return {
          type: "claude",
          config: {
            ...baseConfig,
            apiKey: oauth,
            authType: "oauth",
            model: baseConfig.model ?? DEFAULT_MODEL_FOR_PROVIDER.anthropic,
          },
        };
      }
    }
    const key = await getSecret(agent.organisationId, "api-keys", fallback).catch(() => null);
    if (key) {
      const fallbackAdapter = PROVIDER_TO_ADAPTER[fallback];
      if (!fallbackAdapter) continue;
      return {
        type: fallbackAdapter,
        config: {
          ...baseConfig,
          apiKey: key,
          model: baseConfig.model ?? DEFAULT_MODEL_FOR_PROVIDER[fallback],
        },
      };
    }
  }

  // 5. Env fallback.
  const envKey =
    agent.adapterType === "claude" ? env.ANTHROPIC_API_KEY :
    agent.adapterType === "codex" ? env.OPENAI_API_KEY :
    agent.adapterType === "gemini" ? env.GOOGLE_API_KEY :
    undefined;
  if (envKey) {
    return { type: agent.adapterType, config: { ...baseConfig, apiKey: envKey } };
  }

  // 6. No credentials anywhere — return as-is, adapter will fail loudly.
  return { type: agent.adapterType, config: baseConfig };
}
