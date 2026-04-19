import { logger } from "../utils/logger.js";

/**
 * @deprecated Use startWorkers() from "../workers/index.js" instead.
 * Kept for backward compatibility — this is now a no-op.
 */
export function startSandboxCleanupScheduler(): void {
  logger.debug("[sandbox] cleanup scheduler managed by workers module");
}

export function stopSandboxCleanupScheduler(): void {
  // no-op — lifecycle managed by workers module
}
