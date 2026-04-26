import { eq, and, inArray, count, between, desc } from "drizzle-orm";
import {
  getDatabase,
  pulses,
  pulseLogs,
  replayScenarios,
  replayRuns,
  replayPulseResults,
  simulationResults,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";
import { logger } from "../utils/logger.js";

export interface CreateScenarioInput {
  organisationId: string;
  name: string;
  description?: string;
  sourcePulseIds?: string[];
  filterCriteria?: {
    agentId?: string;
    missionId?: string;
    fromDate?: string;
    toDate?: string;
    pulseType?: string;
  };
  paramOverrides?: Record<string, unknown>;
  createdByUserId?: string;
}

export async function createReplayScenario(input: CreateScenarioInput) {
  const db = getDatabase();

  let pulseIds = input.sourcePulseIds ?? [];

  if (pulseIds.length === 0 && input.filterCriteria) {
    const criteria = input.filterCriteria;
    const conditions = [eq(pulses.organisationId, input.organisationId)];

    if (criteria.agentId) conditions.push(eq(pulses.agentId, criteria.agentId));
    if (criteria.missionId) conditions.push(eq(pulses.missionId as any, criteria.missionId));
    if (criteria.pulseType) conditions.push(eq(pulses.type, criteria.pulseType));
    if (criteria.fromDate && criteria.toDate) {
      conditions.push(between(pulses.createdAt, new Date(criteria.fromDate), new Date(criteria.toDate)));
    }

    const matchedPulses = await db
      .select({ id: pulses.id })
      .from(pulses)
      .where(and(...conditions))
      .orderBy(pulses.createdAt)
      .limit(100);

    pulseIds = matchedPulses.map((p) => p.id);
  }

  if (pulseIds.length === 0) {
    throw ApiError.badRequest("REPLAY_NO_PULSES", "No pulses found matching the criteria");
  }

  const [scenario] = await db
    .insert(replayScenarios)
    .values({
      organisationId: input.organisationId,
      name: input.name,
      description: input.description,
      sourcePulseIds: pulseIds,
      filterCriteria: input.filterCriteria ?? {},
      paramOverrides: input.paramOverrides ?? {},
      createdByUserId: input.createdByUserId,
    })
    .returning();

  return scenario!;
}

export async function getReplayScenario(scenarioId: string) {
  const db = getDatabase();

  const [scenario] = await db
    .select()
    .from(replayScenarios)
    .where(eq(replayScenarios.id, scenarioId))
    .limit(1);

  if (!scenario) {
    throw ApiError.notFound("REPLAY_SCENARIO_NOT_FOUND", "Replay scenario not found");
  }

  return scenario;
}

export async function listReplayScenarios(orgId: string, page: number, limit: number) {
  const db = getDatabase();
  const offset = (page - 1) * limit;

  const conditions = eq(replayScenarios.organisationId, orgId);

  const [items, countResult] = await Promise.all([
    db
      .select()
      .from(replayScenarios)
      .where(conditions)
      .orderBy(desc(replayScenarios.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(replayScenarios).where(conditions),
  ]);

  return {
    data: items,
    pagination: {
      page,
      limit,
      total: countResult[0]?.total ?? 0,
      totalPages: Math.ceil((countResult[0]?.total ?? 0) / limit),
    },
  };
}

export async function startReplayRun(scenarioId: string, paramOverrides?: Record<string, unknown>) {
  const db = getDatabase();

  const scenario = await getReplayScenario(scenarioId);

  const existingRuns = await db
    .select({ id: replayRuns.id })
    .from(replayRuns)
    .where(and(eq(replayRuns.scenarioId, scenarioId), eq(replayRuns.status, "running")))
    .limit(1);

  if (existingRuns.length > 0) {
    throw ApiError.conflict("REPLAY_ALREADY_RUNNING", "A replay run is already in progress for this scenario");
  }

  const pulseIds = scenario.sourcePulseIds as string[];
  const mergedOverrides = { ...(scenario.paramOverrides as Record<string, unknown>), ...paramOverrides };

  const [run] = await db
    .insert(replayRuns)
    .values({
      scenarioId,
      organisationId: scenario.organisationId,
      status: "running",
      totalPulseCount: pulseIds.length,
      paramOverrides: mergedOverrides,
      startedAt: new Date(),
    })
    .returning();

  void executeReplayRun(run!.id, pulseIds, mergedOverrides).catch((err) =>
    logger.error({ err, runId: run!.id }, "[replay] run execution failed"),
  );

  return run!;
}

async function executeReplayRun(runId: string, pulseIds: string[], paramOverrides: Record<string, unknown>) {
  const db = getDatabase();

  try {
    const originalPulses = await db
      .select()
      .from(pulses)
      .where(inArray(pulses.id, pulseIds))
      .orderBy(pulses.createdAt);

    let replayedCount = 0;
    const allDiffs: Array<{ pulseId: string; diff: unknown; matchScore: number }> = [];

    for (const originalPulse of originalPulses) {
      const originalConfig = (originalPulse.config ?? {}) as Record<string, unknown>;
      const replayConfig = { ...originalConfig, ...paramOverrides, _replaySource: originalPulse.id };

      const [replayedPulse] = await db
        .insert(pulses)
        .values({
          organisationId: originalPulse.organisationId,
          agentId: originalPulse.agentId,
          missionId: originalPulse.missionId,
          type: originalPulse.type,
          status: "completed",
          triggeredBy: "replay",
          config: replayConfig,
          simulation: true,
          startedAt: new Date(),
          finishedAt: new Date(),
          metadata: { replayRunId: runId, originalPulseId: originalPulse.id },
        })
        .returning();

      const originalLogs = await db
        .select()
        .from(pulseLogs)
        .where(eq(pulseLogs.pulseId, originalPulse.id))
        .orderBy(pulseLogs.createdAt);

      const originalSimResults = await db
        .select()
        .from(simulationResults)
        .where(eq(simulationResults.pulseId, originalPulse.id))
        .limit(1);

      const originalOutput = {
        status: originalPulse.status,
        durationMs: originalPulse.durationMs,
        config: originalPulse.config,
        metadata: originalPulse.metadata,
        logCount: originalLogs.length,
        simResult: originalSimResults[0] ?? null,
      };

      const replayedOutput = {
        status: replayedPulse!.status,
        durationMs: replayedPulse!.durationMs,
        config: replayedPulse!.config,
        metadata: replayedPulse!.metadata,
        logCount: 0,
        simResult: null,
      };

      const diff = computeDiff(originalOutput, replayedOutput);
      const matchScore = computeMatchScore(originalOutput, replayedOutput);

      await db.insert(replayPulseResults).values({
        runId,
        originalPulseId: originalPulse.id,
        replayedPulseId: replayedPulse!.id,
        status: "completed",
        originalOutput,
        replayedOutput,
        diff,
        matchScore,
      });

      allDiffs.push({ pulseId: originalPulse.id, diff, matchScore });
      replayedCount++;

      await db
        .update(replayRuns)
        .set({ replayedPulseCount: replayedCount })
        .where(eq(replayRuns.id, runId));
    }

    const avgMatchScore = allDiffs.length > 0
      ? Math.round(allDiffs.reduce((sum, d) => sum + d.matchScore, 0) / allDiffs.length)
      : 0;

    await db
      .update(replayRuns)
      .set({
        status: "completed",
        finishedAt: new Date(),
        diffSummary: {
          totalPulses: pulseIds.length,
          replayedPulses: replayedCount,
          averageMatchScore: avgMatchScore,
          paramOverridesApplied: Object.keys(paramOverrides).length,
        },
        diffDetails: allDiffs,
      })
      .where(eq(replayRuns.id, runId));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    await db
      .update(replayRuns)
      .set({ status: "failed", finishedAt: new Date(), errorMessage: message })
      .where(eq(replayRuns.id, runId));
    throw err;
  }
}

function computeDiff(original: Record<string, unknown>, replayed: Record<string, unknown>): Record<string, { original: unknown; replayed: unknown }> {
  const diff: Record<string, { original: unknown; replayed: unknown }> = {};
  const allKeys = new Set([...Object.keys(original), ...Object.keys(replayed)]);

  for (const key of allKeys) {
    const origVal = JSON.stringify(original[key]);
    const replayVal = JSON.stringify(replayed[key]);
    if (origVal !== replayVal) {
      diff[key] = { original: original[key], replayed: replayed[key] };
    }
  }

  return diff;
}

function computeMatchScore(original: Record<string, unknown>, replayed: Record<string, unknown>): number {
  const allKeys = new Set([...Object.keys(original), ...Object.keys(replayed)]);
  if (allKeys.size === 0) return 100;

  let matches = 0;
  for (const key of allKeys) {
    if (JSON.stringify(original[key]) === JSON.stringify(replayed[key])) {
      matches++;
    }
  }

  return Math.round((matches / allKeys.size) * 100);
}

export async function getReplayRun(runId: string) {
  const db = getDatabase();

  const [run] = await db
    .select()
    .from(replayRuns)
    .where(eq(replayRuns.id, runId))
    .limit(1);

  if (!run) {
    throw ApiError.notFound("REPLAY_RUN_NOT_FOUND", "Replay run not found");
  }

  return run;
}

export async function getReplayRunResults(runId: string) {
  const db = getDatabase();

  const run = await getReplayRun(runId);

  const results = await db
    .select()
    .from(replayPulseResults)
    .where(eq(replayPulseResults.runId, runId))
    .orderBy(replayPulseResults.createdAt);

  return { run, results };
}

export async function exportReplayDiffReport(runId: string): Promise<string> {
  const { run, results } = await getReplayRunResults(runId);
  const scenario = await getReplayScenario(run.scenarioId);

  const lines: string[] = [
    `# Replay Diff Report`,
    ``,
    `## Scenario: ${scenario.name}`,
    `- **Run ID:** ${run.id}`,
    `- **Status:** ${run.status}`,
    `- **Started:** ${run.startedAt?.toISOString() ?? "N/A"}`,
    `- **Finished:** ${run.finishedAt?.toISOString() ?? "N/A"}`,
    `- **Pulses replayed:** ${run.replayedPulseCount}/${run.totalPulseCount}`,
    ``,
    `## Summary`,
    `\`\`\`json`,
    JSON.stringify(run.diffSummary, null, 2),
    `\`\`\``,
    ``,
    `## Parameter Overrides`,
    `\`\`\`json`,
    JSON.stringify(run.paramOverrides, null, 2),
    `\`\`\``,
    ``,
    `## Pulse Results`,
    ``,
  ];

  for (const result of results) {
    lines.push(`### Pulse ${result.originalPulseId}`);
    lines.push(`- **Status:** ${result.status}`);
    lines.push(`- **Match Score:** ${result.matchScore ?? "N/A"}%`);
    lines.push(`- **Diff:**`);
    lines.push(`\`\`\`json`);
    lines.push(JSON.stringify(result.diff, null, 2));
    lines.push(`\`\`\``);
    lines.push(``);
  }

  return lines.join("\n");
}
