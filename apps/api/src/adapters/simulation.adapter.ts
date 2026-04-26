import type { PulseContext, PulseResult, AdapterHealthStatus, SimulationCapturedCall } from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:simulation");

const TOKEN_ESTIMATES: Record<string, { inputPer1k: number; outputPer1k: number }> = {
  claude: { inputPer1k: 0.3, outputPer1k: 1.5 },
  codex: { inputPer1k: 0.25, outputPer1k: 1.0 },
  gemini: { inputPer1k: 0.1, outputPer1k: 0.3 },
  http: { inputPer1k: 0, outputPer1k: 0 },
};

export interface SimulationAdapterOptions {
  mockResponses?: boolean;
  captureContext?: boolean;
  estimatedLatencyMs?: number;
}

export class SimulationAdapter implements AgentAdapter {
  readonly type;
  private inner: AgentAdapter;
  private opts: SimulationAdapterOptions;
  private calls: SimulationCapturedCall[] = [];
  private capturedResult: PulseResult | null = null;

  constructor(inner: AgentAdapter, opts: SimulationAdapterOptions = {}) {
    this.type = inner.type;
    this.inner = inner;
    this.opts = opts;
  }

  async connect(): Promise<void> {
    this.recordCall("connect", []);
    if (!this.opts.mockResponses) {
      await this.inner.connect();
    }
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    this.recordCall("execute", [{ ...context, apiToken: "[REDACTED]" }]);

    if (this.opts.mockResponses) {
      const estimatedTokensIn = this.estimateInputTokens(context);
      const estimatedTokensOut = Math.floor(estimatedTokensIn * 0.6);
      const costs = TOKEN_ESTIMATES[this.type] ?? TOKEN_ESTIMATES.http!;
      const estimatedCost = Math.round(
        (estimatedTokensIn / 1000) * costs.inputPer1k +
        (estimatedTokensOut / 1000) * costs.outputPer1k
      );

      this.capturedResult = {
        success: true,
        tokensIn: estimatedTokensIn,
        tokensOut: estimatedTokensOut,
        latencyMs: this.opts.estimatedLatencyMs ?? 2000,
        costCents: estimatedCost,
        model: `${this.type}-simulation`,
        output: `[SIMULATION] Dry-run for agent ${context.agentId} — no real execution performed`,
        metadata: { simulation: true, estimatedAt: new Date().toISOString() },
      };

      log.info({ runId: context.runId, type: this.type }, "simulation mock execution");
      return this.capturedResult;
    }

    const result = await this.inner.execute({ ...context, simulation: true });
    this.capturedResult = result;
    this.recordCall("execute:result", [result]);
    return result;
  }

  async cancel(runId: string): Promise<void> {
    this.recordCall("cancel", [runId]);
    if (!this.opts.mockResponses) {
      await this.inner.cancel(runId);
    }
  }

  async disconnect(): Promise<void> {
    this.recordCall("disconnect", []);
    if (!this.opts.mockResponses) {
      await this.inner.disconnect();
    }
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    if (this.opts.mockResponses) {
      return { healthy: true, latencyMs: 0 };
    }
    return this.inner.healthCheck();
  }

  getCapturedCalls(): SimulationCapturedCall[] {
    return [...this.calls];
  }

  getCapturedResult(): PulseResult | null {
    return this.capturedResult;
  }

  private recordCall(method: string, args: unknown[]) {
    this.calls.push({
      method,
      args,
      timestamp: new Date().toISOString(),
    });
  }

  private estimateInputTokens(context: PulseContext): number {
    let estimate = 200;
    if (context.mission) {
      estimate += Math.ceil((context.mission.title.length + (context.mission.description?.length ?? 0)) / 4);
    }
    if (context.knowledge) {
      estimate += context.knowledge.totalTokens;
    }
    return estimate;
  }
}
