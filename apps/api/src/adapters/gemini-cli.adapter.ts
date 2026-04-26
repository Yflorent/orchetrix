import os from "node:os";
import type {
  PulseContext,
  PulseResult,
  AdapterHealthStatus,
  GeminiCliAdapterConfig,
} from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { buildSystemPrompt, runCli, isUnknownSessionError } from "./adapter.utils.js";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:gemini-cli");

const DEFAULT_COMMAND = "gemini";
const DEFAULT_TIMEOUT_MS = 180_000;

/**
 * Spawns the Google `gemini` CLI with `--output-format stream-json` and
 * parses its JSONL. Unlike claude/codex, gemini takes its prompt via
 * `--prompt <text>` (full arg, not stdin) and uses `--resume <id>` for
 * session continuity.
 */
export class GeminiCliAdapter implements AgentAdapter {
  readonly type = "gemini-cli" as const;
  private config: GeminiCliAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: GeminiCliAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    log.info({ command: this.config.command ?? DEFAULT_COMMAND }, "gemini-cli adapter ready");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    const start = performance.now();
    const command = this.config.command ?? DEFAULT_COMMAND;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const cwd = this.config.cwd ?? os.tmpdir();

    const systemPrompt = buildSystemPrompt(context);
    const userMessage = buildUserMessage(context);
    const prompt = `${systemPrompt}\n\n---\n\n${userMessage}`;

    const buildArgs = (resumeSessionId: string | null): string[] => {
      const args: string[] = ["--output-format", "stream-json"];
      if (resumeSessionId) args.push("--resume", resumeSessionId);
      if (this.config.model) args.push("--model", this.config.model);
      args.push("--approval-mode", "yolo", "--sandbox=none");
      args.push("--prompt", prompt);
      return args;
    };

    const abort = new AbortController();
    this.activeRuns.set(context.runId, abort);

    const runOnce = (resumeSessionId: string | null) =>
      runCli({
        command,
        args: buildArgs(resumeSessionId),
        cwd,
        timeoutMs,
        signal: abort.signal,
        onLog: context.onLog,
      });

    try {
      let { stdout, stderr, exitCode, timedOut } = await runOnce(context.resumeSessionId ?? null);

      if (
        context.resumeSessionId &&
        !timedOut &&
        exitCode !== 0 &&
        isUnknownSessionError(stdout, stderr)
      ) {
        log.info({ runId: context.runId }, "gemini resume unknown, retrying without it");
        ({ stdout, stderr, exitCode, timedOut } = await runOnce(null));
      }

      if (timedOut) {
        throw new ApiError(504, "ADAPTER_TIMEOUT", `gemini-cli timed out after ${timeoutMs}ms`);
      }

      const parsed = parseGeminiJsonl(stdout);
      const latencyMs = Math.round(performance.now() - start);

      if (exitCode !== 0 && parsed.summary.length === 0) {
        const msg = parsed.errorMessage || extractFirstLine(stderr) || `gemini CLI exited with code ${exitCode}`;
        if (/not\s+logged\s+in|please\s+log\s+in|login\s+required|unauthorized/i.test(msg)) {
          throw new ApiError(502, "ADAPTER_AUTH_FAILED", "gemini CLI is not logged in. Run `gemini` interactively once to authenticate.");
        }
        throw new ApiError(502, "ADAPTER_ERROR", `gemini-cli error: ${msg}`);
      }

      return {
        success: exitCode === 0 && !parsed.errorMessage,
        tokensIn: parsed.inputTokens,
        tokensOut: parsed.outputTokens,
        latencyMs,
        costCents: Math.round((parsed.costUsd ?? 0) * 100 * 100) / 100,
        model: this.config.model || "gemini",
        output: parsed.summary,
        sessionId: parsed.sessionId,
        billingType: "subscription",
        error: parsed.errorMessage ?? undefined,
        metadata: {
          sessionId: parsed.sessionId,
        },
      };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      throw new ApiError(502, "ADAPTER_ERROR", `gemini-cli error: ${msg}`);
    } finally {
      this.activeRuns.delete(context.runId);
    }
  }

  async cancel(runId: string): Promise<void> {
    const controller = this.activeRuns.get(runId);
    if (controller) {
      controller.abort();
      this.activeRuns.delete(runId);
    }
  }

  async disconnect(): Promise<void> {
    for (const [, controller] of this.activeRuns) controller.abort();
    this.activeRuns.clear();
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    const command = this.config.command ?? DEFAULT_COMMAND;
    const start = performance.now();
    try {
      const { stdout, exitCode } = await runCli({
        command,
        args: ["--version"],
        cwd: this.config.cwd ?? os.tmpdir(),
        timeoutMs: 5_000,
      });
      return {
        healthy: exitCode === 0,
        latencyMs: Math.round(performance.now() - start),
        error: exitCode === 0 ? stdout.trim() : `gemini --version exited ${exitCode}`,
      };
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
  if (context.prompt) {
    return context.mission
      ? `Mission "${context.mission.title}" (${context.mission.priority}, ${context.mission.status}):\n${context.mission.description ?? ""}\n\nTask:\n${context.prompt}`
      : context.prompt;
  }
  if (context.mission) {
    return `Mission "${context.mission.title}" (${context.mission.priority}, ${context.mission.status})${context.mission.description ? `:\n${context.mission.description}` : ""}`;
  }
  return `No explicit task provided for pulse ${context.runId}. Respond with "NO_TASK: waiting for instructions".`;
}

interface GeminiParsed {
  sessionId: string | null;
  summary: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  errorMessage: string | null;
}

function parseGeminiJsonl(stdout: string): GeminiParsed {
  let sessionId: string | null = null;
  let errorMessage: string | null = null;
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd: number | null = null;
  const messages: string[] = [];

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.startsWith("{")) continue;
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    // Gemini emits session IDs under several keys depending on version.
    const maybeSession =
      (typeof event.session_id === "string" && event.session_id) ||
      (typeof event.sessionId === "string" && event.sessionId) ||
      (typeof event.conversation_id === "string" && event.conversation_id) ||
      null;
    if (maybeSession) sessionId = maybeSession;

    const type = typeof event.type === "string" ? event.type : "";

    if (type === "assistant") {
      const msg = event.message as Record<string, unknown> | undefined;
      const content = Array.isArray(msg?.content) ? msg!.content : [];
      for (const part of content) {
        if (typeof part !== "object" || part === null) continue;
        const p = part as Record<string, unknown>;
        if (p.type === "text" && typeof p.text === "string") messages.push(p.text);
      }
      continue;
    }

    if (type === "text") {
      const part = (event.part ?? {}) as Record<string, unknown>;
      if (typeof part.text === "string" && part.text.trim()) messages.push(part.text);
      continue;
    }

    if (type === "result") {
      const resultText = typeof event.result === "string" ? event.result : "";
      if (resultText.trim() && messages.length === 0) messages.push(resultText);
      const usage = (event.usage ?? event.usageMetadata) as Record<string, unknown> | undefined;
      accumulateUsage(usage);
      if (typeof event.total_cost_usd === "number") costUsd = event.total_cost_usd;
      if (event.is_error === true) {
        const err = typeof event.error === "string" ? event.error : typeof event.message === "string" ? event.message : "";
        if (err) errorMessage = err;
      }
      continue;
    }

    if (type === "error" || (type === "system" && event.subtype === "error")) {
      const err = typeof event.error === "string" ? event.error : typeof event.message === "string" ? event.message : "";
      if (err) errorMessage = err;
      continue;
    }

    if (event.usage || event.usageMetadata) {
      accumulateUsage((event.usage ?? event.usageMetadata) as Record<string, unknown>);
    }
  }

  function accumulateUsage(u: Record<string, unknown> | undefined) {
    if (!u) return;
    const src = (u.usageMetadata as Record<string, unknown>) ?? u;
    if (typeof src.input_tokens === "number") inputTokens = src.input_tokens;
    else if (typeof src.promptTokenCount === "number") inputTokens = src.promptTokenCount;
    if (typeof src.output_tokens === "number") outputTokens = src.output_tokens;
    else if (typeof src.candidatesTokenCount === "number") outputTokens = src.candidatesTokenCount;
  }

  return {
    sessionId,
    summary: messages.join("\n\n").trim(),
    inputTokens,
    outputTokens,
    costUsd,
    errorMessage,
  };
}

function extractFirstLine(text: string): string | null {
  return text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? null;
}
