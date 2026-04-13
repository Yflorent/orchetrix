import Anthropic from "@anthropic-ai/sdk";
import type { PulseContext, PulseResult, AdapterHealthStatus, ClaudeAdapterConfig } from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { withRetry, withTimeout, buildSystemPrompt, mapAdapterError } from "./adapter.utils.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:claude");

const DEFAULT_MODEL = "claude-sonnet-4-20250514";
const DEFAULT_MAX_TOKENS = 4096;
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_RETRIES = 3;

const COST_PER_1K: Record<string, { input: number; output: number }> = {
  "claude-opus-4-20250514": { input: 1.5, output: 7.5 },
  "claude-sonnet-4-20250514": { input: 0.3, output: 1.5 },
  "claude-haiku-3-5-20241022": { input: 0.08, output: 0.4 },
};

export class ClaudeAdapter implements AgentAdapter {
  readonly type = "claude" as const;
  private client: Anthropic | null = null;
  private config: ClaudeAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: ClaudeAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    this.client = new Anthropic({ apiKey: this.config.apiKey });
    log.info("Claude adapter connected");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    if (!this.client) throw new Error("Adapter not connected");

    const model = this.config.model ?? DEFAULT_MODEL;
    const maxTokens = this.config.maxTokens ?? DEFAULT_MAX_TOKENS;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxRetries = this.config.maxRetries ?? DEFAULT_MAX_RETRIES;

    const controller = new AbortController();
    this.activeRuns.set(context.runId, controller);

    const systemPrompt = this.config.systemPrompt
      ? `${this.config.systemPrompt}\n\n${buildSystemPrompt(context)}`
      : buildSystemPrompt(context);

    const start = performance.now();

    try {
      const response = await withTimeout(
        () =>
          withRetry(
            () =>
              this.client!.messages.create({
                model,
                max_tokens: maxTokens,
                temperature: this.config.temperature,
                system: systemPrompt,
                messages: [
                  {
                    role: "user",
                    content: buildUserMessage(context),
                  },
                ],
              }),
            { maxRetries },
          ),
        timeoutMs,
      );

      const latencyMs = Math.round(performance.now() - start);
      const tokensIn = response.usage.input_tokens;
      const tokensOut = response.usage.output_tokens;
      const costCents = computeCost(model, tokensIn, tokensOut);

      const output = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");

      log.info({ runId: context.runId, model, tokensIn, tokensOut, latencyMs }, "claude execution complete");

      return {
        success: response.stop_reason === "end_turn",
        tokensIn,
        tokensOut,
        latencyMs,
        costCents,
        model,
        output,
        metadata: { stopReason: response.stop_reason },
      };
    } catch (err) {
      log.error({ runId: context.runId, latencyMs: Math.round(performance.now() - start), error: String(err) }, "claude execution failed");
      throw mapAdapterError(err, "claude");
    } finally {
      this.activeRuns.delete(context.runId);
    }
  }

  async cancel(runId: string): Promise<void> {
    const controller = this.activeRuns.get(runId);
    if (controller) {
      controller.abort();
      this.activeRuns.delete(runId);
      log.info({ runId }, "claude run cancelled");
    }
  }

  async disconnect(): Promise<void> {
    for (const [, controller] of this.activeRuns) {
      controller.abort();
    }
    this.activeRuns.clear();
    this.client = null;
    log.info("Claude adapter disconnected");
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    if (!this.client) {
      return { healthy: false, latencyMs: 0, error: "Adapter not connected" };
    }

    const start = performance.now();
    try {
      await this.client.messages.create({
        model: this.config.model ?? DEFAULT_MODEL,
        max_tokens: 10,
        messages: [{ role: "user", content: "ping" }],
      });
      return { healthy: true, latencyMs: Math.round(performance.now() - start) };
    } catch (err) {
      return {
        healthy: false,
        latencyMs: Math.round(performance.now() - start),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

function buildUserMessage(context: PulseContext): string {
  if (context.mission) {
    return `Execute mission "${context.mission.title}" (ID: ${context.mission.id}).\nPriority: ${context.mission.priority}\nStatus: ${context.mission.status}`;
  }
  return `Execute pulse run ${context.runId} (trigger: ${context.trigger}).`;
}

function computeCost(model: string, tokensIn: number, tokensOut: number): number {
  const rate = COST_PER_1K[model] ?? { input: 0.3, output: 1.5 };
  return Math.round(((tokensIn * rate.input + tokensOut * rate.output) / 1000) * 100) / 100;
}
