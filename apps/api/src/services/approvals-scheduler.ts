import { logger } from "../utils/logger.js";

/**
 * @deprecated Use startWorkers() from "../workers/index.js" instead.
 * Kept for backward compatibility — this is now a no-op.
 */
export function startApprovalEscalationScheduler(): void {
  logger.debug("[approvals] escalation scheduler managed by workers module");
}

export function stopApprovalEscalationScheduler(): void {
  // no-op — lifecycle managed by workers module
}
