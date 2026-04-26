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

// Serialise OAuth calls (Claude Pro / Max subscription tokens) to avoid the
// very tight per-minute quota that ships with those tokens. Each token gets
// its own queue so different orgs/users don't block each other. We also
// enforce a minimum delay between consecutive calls on the same token to
// soften short bursts.
const OAUTH_MIN_DELAY_MS = 10_000;
const oauthQueues = new Map<string, Promise<unknown>>();
const oauthLastRun = new Map<string, number>();

function oauthTokenKey(token: string): string {
  // We don't log or persist this; it's an in-memory Map key. Using a short
  // slice keeps debug logs from leaking the token.
  return token.length > 20
    ? `${token.slice(0, 12)}…${token.slice(-6)}`
    : token;
}

async function throttleOAuth<T>(token: string, fn: () => Promise<T>): Promise<T> {
  const key = oauthTokenKey(token);
  const prev = oauthQueues.get(key) ?? Promise.resolve();
  const next = prev.then(async () => {
    const last = oauthLastRun.get(key) ?? 0;
    const waitMs = Math.max(0, OAUTH_MIN_DELAY_MS - (Date.now() - last));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    try {
      return await fn();
    } finally {
      oauthLastRun.set(key, Date.now());
    }
  });
  // Swallow rejections in the queue ref so the next caller isn't short-circuited.
  oauthQueues.set(key, next.catch(() => {}));
  return next as Promise<T>;
}

export class ClaudeAdapter implements AgentAdapter {
  readonly type = "claude" as const;
  private client: Anthropic | null = null;
  private config: ClaudeAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: ClaudeAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    const isOAuth =
      this.config.authType === "oauth" ||
      (this.config.authType === undefined && this.config.apiKey.startsWith("sk-ant-oat"));

    if (isOAuth) {
      // `apiKey: null` is required so the SDK doesn't fall back to reading
      // ANTHROPIC_API_KEY from the env — having both apiKey and authToken
      // triggers "Could not resolve authentication method" downstream.
      this.client = new Anthropic({
        apiKey: null,
        authToken: this.config.apiKey,
        defaultHeaders: { "anthropic-beta": "oauth-2025-04-20" },
      });
    } else {
      this.client = new Anthropic({ apiKey: this.config.apiKey });
    }
    log.info({ authType: isOAuth ? "oauth" : "api_key" }, "Claude adapter connected");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    if (!this.client) throw new Error("Adapter not connected");

    // Guard against garbage model IDs saved before validation landed — legacy
    // org settings could contain single-character values that produce a 404
    // "model: k" at the Anthropic endpoint. A real model slug always contains
    // a hyphen and is at least 5 chars.
    const configuredModel = this.config.model?.trim();
    const model =
      configuredModel && configuredModel.length >= 5 && /[-/.]/.test(configuredModel)
        ? configuredModel
        : DEFAULT_MODEL;
    if (configuredModel && configuredModel !== model) {
      log.warn({ configuredModel, fallback: model }, "rejected malformed model, falling back to default");
    }
    const maxTokens = this.config.maxTokens ?? DEFAULT_MAX_TOKENS;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxRetries = this.config.maxRetries ?? DEFAULT_MAX_RETRIES;

    const controller = new AbortController();
    this.activeRuns.set(context.runId, controller);

    const systemPrompt = this.config.systemPrompt
      ? `${this.config.systemPrompt}\n\n${buildSystemPrompt(context)}`
      : buildSystemPrompt(context);

    const start = performance.now();
    const isOAuth =
      this.config.authType === "oauth" ||
      (this.config.authType === undefined && this.config.apiKey.startsWith("sk-ant-oat"));

    const doCall = () =>
      withTimeout(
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

    try {
      // OAuth tokens have a tight quota shared with the user's Claude Code
      // usage — we serialise + pace calls per-token to avoid flooding 429s.
      const response = await (isOAuth ? throttleOAuth(this.config.apiKey, doCall) : doCall());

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
        billingType: isOAuth ? "subscription" : "api",
        metadata: { stopReason: response.stop_reason },
      };
    } catch (err) {
      log.error({ runId: context.runId, latencyMs: Math.round(performance.now() - start), error: String(err) }, "claude execution failed");
      throw mapAdapterError(err, "claude", { authType: this.config.authType });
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
  const parts: string[] = [];
  if (context.mission) {
    parts.push(
      `Mission "${context.mission.title}" (ID: ${context.mission.id}, priority: ${context.mission.priority}, status: ${context.mission.status}).`,
    );
    if (context.mission.description) {
      parts.push(`\nMission description:\n${context.mission.description}`);
    }
  }
  if (context.prompt) {
    parts.push(context.mission ? `\nTask:\n${context.prompt}` : context.prompt);
  }
  if (parts.length === 0) {
    return `No explicit task provided for pulse ${context.runId} (trigger: ${context.trigger}). Please respond with "NO_TASK: waiting for instructions" so the operator knows nothing ran.`;
  }
  return parts.join("\n");
}

function computeCost(model: string, tokensIn: number, tokensOut: number): number {
  const rate = COST_PER_1K[model] ?? { input: 0.3, output: 1.5 };
  return Math.round(((tokensIn * rate.input + tokensOut * rate.output) / 1000) * 100) / 100;
}
