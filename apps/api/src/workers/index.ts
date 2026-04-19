import { getBullConnection, closeRedisConnection } from "./connection.js";
import { createQueue, createWorker, createTypedWorker, closeAllQueues, QUEUE_NAMES } from "./queues.js";
import { logger } from "../utils/logger.js";
import { getEnv } from "../config/index.js";
import { cleanupExpiredSandboxes } from "../services/sandbox.js";
import { processEscalations } from "../services/approvals.js";
import { runDigestCycle } from "../email/service.js";
import { triggerPulse } from "../services/pulse.js";
import { processSearchIndexJob, type SearchIndexJobData } from "./search-ingest.js";

interface FallbackHandle {
  name: string;
  timer: ReturnType<typeof setInterval>;
}

const fallbackTimers: FallbackHandle[] = [];

function startFallbackScheduler(name: string, intervalMs: number, fn: () => Promise<unknown>): void {
  const timer = setInterval(() => {
    fn().catch((err) => logger.error({ err, scheduler: name }, "[scheduler] fallback cycle failed"));
  }, intervalMs);
  if (typeof timer === "object" && timer && "unref" in timer) {
    (timer as { unref?: () => void }).unref?.();
  }
  fallbackTimers.push({ name, timer });
  logger.info({ name, intervalMs }, "[scheduler] fallback (in-memory) scheduler started");
}

export function startWorkers(): void {
  const env = getEnv();
  if (env.NODE_ENV === "test") return;

  const connection = getBullConnection();

  if (!connection) {
    logger.info("[workers] REDIS_URL not set — using in-memory setInterval fallback");

    startFallbackScheduler("sandbox-cleanup", 300_000, async () => {
      const count = await cleanupExpiredSandboxes();
      if (count > 0) logger.info({ count }, "[sandbox] cleaned up expired sandboxes");
    });

    startFallbackScheduler("approvals-escalation", 60_000, processEscalations);
    startFallbackScheduler("notifications-digest", env.EMAIL_DIGEST_CRON_MS, runDigestCycle);

    return;
  }

  logger.info("[workers] Redis connected — starting BullMQ workers");

  const cleanupQueue = createQueue(QUEUE_NAMES.CLEANUP, connection);
  cleanupQueue.upsertJobScheduler("sandbox-cleanup-repeat", { every: 300_000 }, { name: "sandbox-cleanup" });
  createWorker(QUEUE_NAMES.CLEANUP, async () => {
    const count = await cleanupExpiredSandboxes();
    if (count > 0) logger.info({ count }, "[sandbox] cleaned up expired sandboxes");
  }, connection);

  const approvalsQueue = createQueue(QUEUE_NAMES.APPROVALS, connection);
  approvalsQueue.upsertJobScheduler("approvals-escalation-repeat", { every: 60_000 }, { name: "approvals-escalation" });
  createWorker(QUEUE_NAMES.APPROVALS, processEscalations, connection);

  const digestQueue = createQueue(QUEUE_NAMES.NOTIFICATIONS, connection);
  digestQueue.upsertJobScheduler("digest-repeat", { every: env.EMAIL_DIGEST_CRON_MS }, { name: "digest" });
  createWorker(QUEUE_NAMES.NOTIFICATIONS, runDigestCycle, connection);

  createQueue(QUEUE_NAMES.PULSE, connection);
  createTypedWorker<{ agentId: string; organisationId: string }>(
    QUEUE_NAMES.PULSE,
    async (job) => {
      const { agentId, organisationId } = job.data;
      await triggerPulse({ agentId, organisationId, trigger: "schedule" });
    },
    connection,
  );

  createQueue(QUEUE_NAMES.SEARCH_INDEX, connection);
  createTypedWorker<SearchIndexJobData>(
    QUEUE_NAMES.SEARCH_INDEX,
    processSearchIndexJob,
    connection,
  );

  logger.info(
    { queues: [QUEUE_NAMES.CLEANUP, QUEUE_NAMES.APPROVALS, QUEUE_NAMES.NOTIFICATIONS, QUEUE_NAMES.PULSE, QUEUE_NAMES.SEARCH_INDEX] },
    "[workers] all BullMQ queues and workers started",
  );
}

export async function stopWorkers(): Promise<void> {
  for (const { name, timer } of fallbackTimers) {
    clearInterval(timer);
    logger.info({ name }, "[scheduler] fallback scheduler stopped");
  }
  fallbackTimers.length = 0;

  await closeAllQueues();
  await closeRedisConnection();
}

export { QUEUE_NAMES, createQueue, getQueue } from "./queues.js";
export { getBullConnection } from "./connection.js";
