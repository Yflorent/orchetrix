import { GoogleGenerativeAI } from "@google/generative-ai";
import type { PulseContext, PulseResult, AdapterHealthStatus, GeminiAdapterConfig } from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { withRetry, withTimeout, buildSystemPrompt, mapAdapterError } from "./adapter.utils.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:gemini");

const DEFAULT_MODEL = "gemini-2.0-flash";
const DEFAULT_MAX_OUTPUT_TOKENS = 4096;
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_RETRIES = 3;

const COST_PER_1K: Record<string, { input: number; output: number }> = {
  "gemini-2.0-flash": { input: 0.01, output: 0.04 },
  "gemini-2.0-pro": { input: 0.125, output: 0.5 },
  "gemini-1.5-pro": { input: 0.125, output: 0.5 },
  "gemini-1.5-flash": { input: 0.0075, output: 0.03 },
};

export class GeminiAdapter implements AgentAdapter {
  readonly type = "gemini" as const;
  private genAI: GoogleGenerativeAI | null = null;
  private config: GeminiAdapterConfig;
  private activeRuns = new Set<string>();

  constructor(config: GeminiAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    this.genAI = new GoogleGenerativeAI(this.config.apiKey);
    log.info("Gemini adapter connected");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    if (!this.genAI) throw new Error("Adapter not connected");

    const modelName = this.config.model ?? DEFAULT_MODEL;
    const maxOutputTokens = this.config.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxRetries = this.config.maxRetries ?? DEFAULT_MAX_RETRIES;

    this.activeRuns.add(context.runId);

    const systemPrompt = this.config.systemInstruction
      ? `${this.config.systemInstruction}\n\n${buildSystemPrompt(context)}`
      : buildSystemPrompt(context);

    const start = performance.now();

    try {
      const model = this.genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: systemPrompt,
        generationConfig: {
          maxOutputTokens,
          temperature: this.config.temperature,
        },
      });

      const response = await withTimeout(
        () =>
          withRetry(
            () => model.generateContent(buildUserMessage(context)),
            { maxRetries },
          ),
        timeoutMs,
      );

      const latencyMs = Math.round(performance.now() - start);
      const result = response.response;
      const usage = result.usageMetadata;
      const tokensIn = usage?.promptTokenCount ?? 0;
      const tokensOut = usage?.candidatesTokenCount ?? 0;
      const costCents = computeCost(modelName, tokensIn, tokensOut);

      const output = result.text();
      const finishReason = result.candidates?.[0]?.finishReason;

      log.info({ runId: context.runId, model: modelName, tokensIn, tokensOut, latencyMs }, "gemini execution complete");

      return {
        success: finishReason === "STOP",
        tokensIn,
        tokensOut,
        latencyMs,
        costCents,
        model: modelName,
        output,
        metadata: { finishReason },
      };
    } catch (err) {
      log.error({ runId: context.runId, error: String(err) }, "gemini execution failed");
      throw mapAdapterError(err, "gemini");
    } finally {
      this.activeRuns.delete(context.runId);
    }
  }

  async cancel(runId: string): Promise<void> {
    this.activeRuns.delete(runId);
    log.info({ runId }, "gemini run marked cancelled");
  }

  async disconnect(): Promise<void> {
    this.activeRuns.clear();
    this.genAI = null;
    log.info("Gemini adapter disconnected");
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    if (!this.genAI) {
      return { healthy: false, latencyMs: 0, error: "Adapter not connected" };
    }

    const start = performance.now();
    try {
      const model = this.genAI.getGenerativeModel({
        model: this.config.model ?? DEFAULT_MODEL,
        generationConfig: { maxOutputTokens: 10 },
      });
      await model.generateContent("ping");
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
  const rate = COST_PER_1K[model] ?? { input: 0.01, output: 0.04 };
  return Math.round(((tokensIn * rate.input + tokensOut * rate.output) / 1000) * 100) / 100;
}
