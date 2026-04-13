import OpenAI from "openai";
import type { PulseContext, PulseResult, AdapterHealthStatus, CodexAdapterConfig } from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { withRetry, withTimeout, buildSystemPrompt, mapAdapterError } from "./adapter.utils.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:codex");

const DEFAULT_MODEL = "gpt-4o";
const DEFAULT_MAX_TOKENS = 4096;
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_RETRIES = 3;

const COST_PER_1K: Record<string, { input: number; output: number }> = {
  "gpt-4o": { input: 0.25, output: 1.0 },
  "gpt-4o-mini": { input: 0.015, output: 0.06 },
  "gpt-4-turbo": { input: 1.0, output: 3.0 },
  "o1": { input: 1.5, output: 6.0 },
};

export class CodexAdapter implements AgentAdapter {
  readonly type = "codex" as const;
  private client: OpenAI | null = null;
  private config: CodexAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: CodexAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    this.client = new OpenAI({
      apiKey: this.config.apiKey,
      organization: this.config.organization,
    });
    log.info("Codex adapter connected");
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
              this.client!.chat.completions.create({
                model,
                max_tokens: maxTokens,
                temperature: this.config.temperature,
                messages: [
                  { role: "system", content: systemPrompt },
                  { role: "user", content: buildUserMessage(context) },
                ],
              }),
            { maxRetries },
          ),
        timeoutMs,
      );

      const latencyMs = Math.round(performance.now() - start);
      const tokensIn = response.usage?.prompt_tokens ?? 0;
      const tokensOut = response.usage?.completion_tokens ?? 0;
      const costCents = computeCost(model, tokensIn, tokensOut);

      const output = response.choices[0]?.message?.content ?? "";
      const finishReason = response.choices[0]?.finish_reason;

      log.info({ runId: context.runId, model, tokensIn, tokensOut, latencyMs }, "codex execution complete");

      return {
        success: finishReason === "stop",
        tokensIn,
        tokensOut,
        latencyMs,
        costCents,
        model,
        output,
        metadata: { finishReason },
      };
    } catch (err) {
      log.error({ runId: context.runId, error: String(err) }, "codex execution failed");
      throw mapAdapterError(err, "codex");
    } finally {
      this.activeRuns.delete(context.runId);
    }
  }

  async cancel(runId: string): Promise<void> {
    const controller = this.activeRuns.get(runId);
    if (controller) {
      controller.abort();
      this.activeRuns.delete(runId);
      log.info({ runId }, "codex run cancelled");
    }
  }

  async disconnect(): Promise<void> {
    for (const [, controller] of this.activeRuns) {
      controller.abort();
    }
    this.activeRuns.clear();
    this.client = null;
    log.info("Codex adapter disconnected");
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    if (!this.client) {
      return { healthy: false, latencyMs: 0, error: "Adapter not connected" };
    }

    const start = performance.now();
    try {
      await this.client.chat.completions.create({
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
  const rate = COST_PER_1K[model] ?? { input: 0.25, output: 1.0 };
  return Math.round(((tokensIn * rate.input + tokensOut * rate.output) / 1000) * 100) / 100;
}
