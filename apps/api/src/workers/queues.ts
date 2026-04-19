import { Queue, Worker, type ConnectionOptions, type Job } from "bullmq";
import { logger } from "../utils/logger.js";

export const QUEUE_NAMES = {
  PULSE: "pulse-schedule",
  NOTIFICATIONS: "notifications-digest",
  APPROVALS: "approvals-escalation",
  CLEANUP: "sandbox-cleanup",
  SEARCH_INDEX: "search-index",
} as const;

const queues = new Map<string, Queue>();
const workers = new Map<string, Worker>();

export function createQueue(name: string, connection: ConnectionOptions): Queue {
  const existing = queues.get(name);
  if (existing) return existing;

  const queue = new Queue(name, { connection });
  queues.set(name, queue);
  return queue;
}

export function createTypedWorker<T = unknown>(
  name: string,
  processor: (job: Job<T>) => Promise<void>,
  connection: ConnectionOptions,
): Worker {
  const existing = workers.get(name);
  if (existing) return existing;

  const worker = new Worker<T>(name, processor, { connection, concurrency: 1 });

  worker.on("failed", (_job, err) => {
    logger.error({ err, queue: name }, "[worker] job failed");
  });

  worker.on("completed", () => {
    logger.debug({ queue: name }, "[worker] job completed");
  });

  workers.set(name, worker);
  return worker;
}

export function createWorker(
  name: string,
  processor: () => Promise<unknown>,
  connection: ConnectionOptions,
): Worker {
  return createTypedWorker(name, async () => { await processor(); }, connection);
}

export async function closeAllQueues(): Promise<void> {
  const closePromises: Promise<void>[] = [];
  for (const w of workers.values()) closePromises.push(w.close());
  for (const q of queues.values()) closePromises.push(q.close());
  await Promise.all(closePromises);
  workers.clear();
  queues.clear();
}

export function getQueue(name: string): Queue | undefined {
  return queues.get(name);
}
