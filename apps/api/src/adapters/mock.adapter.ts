import type {
  PulseContext,
  PulseResult,
  AdapterHealthStatus,
} from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:mock");

export interface MockAdapterConfig {
  /** Optional artificial latency in ms. Defaults to 500ms for a believable UX. */
  latencyMs?: number;
  /** Fixed response to return. If omitted, a canned string based on the mission is used. */
  response?: string;
  /** Force a failure outcome for testing error paths. */
  shouldFail?: boolean;
}

/**
 * MockAdapter — a zero-cost, zero-dependency adapter that returns a canned
 * response. Used:
 *   - as the default for demo orgs when no real LLM key is set
 *   - in tests for deterministic agent execution
 *
 * The pulse completes with fabricated but well-formed metrics so the rest of
 * the pipeline (metrics, cost, logs) can be exercised end-to-end.
 */
export class MockAdapter implements AgentAdapter {
  readonly type = "mock" as const;
  private config: MockAdapterConfig;

  constructor(config: MockAdapterConfig = {}) {
    this.config = config;
  }

  async connect(): Promise<void> {
    log.debug("mock adapter connected");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    const latency = this.config.latencyMs ?? 500;
    await new Promise((r) => setTimeout(r, latency));

    if (this.config.shouldFail) {
      return {
        success: false,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: latency,
        costCents: 0,
        model: "mock-fail",
        output: "",
        error: "Mock adapter forced failure",
      };
    }

    const output =
      this.config.response ??
      (context.mission
        ? `[MOCK] Executed mission "${context.mission.title}" (priority: ${context.mission.priority}). Simulated output — wire a real LLM adapter for actual work.`
        : `[MOCK] Pulse ${context.runId} executed via ${context.trigger} trigger.`);

    const tokensIn = 120 + Math.floor(Math.random() * 40);
    const tokensOut = 80 + Math.floor(Math.random() * 60);

    return {
      success: true,
      tokensIn,
      tokensOut,
      latencyMs: latency,
      costCents: 0,
      model: "mock",
      output,
      metadata: { mock: true },
    };
  }

  async cancel(): Promise<void> {
    // no-op — no in-flight network call to cancel
  }

  async disconnect(): Promise<void> {
    log.debug("mock adapter disconnected");
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    return { healthy: true, latencyMs: 1 };
  }
}
