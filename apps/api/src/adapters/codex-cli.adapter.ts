import os from "node:os";
import type {
  PulseContext,
  PulseResult,
  AdapterHealthStatus,
  CodexCliAdapterConfig,
} from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { buildSystemPrompt, runCli, isUnknownSessionError } from "./adapter.utils.js";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:codex-cli");

const DEFAULT_COMMAND = "codex";
const DEFAULT_TIMEOUT_MS = 180_000;

/**
 * Spawns the OpenAI `codex` CLI (ChatGPT subscription / API key) via
 * `codex exec --json` and parses its JSONL stream. Session continuity is
 * handled via `codex exec ... resume <thread_id> -`.
 */
export class CodexCliAdapter implements AgentAdapter {
  readonly type = "codex-cli" as const;
  private config: CodexCliAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: CodexCliAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    log.info({ command: this.config.command ?? DEFAULT_COMMAND }, "codex-cli adapter ready");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    const start = performance.now();
    const command = this.config.command ?? DEFAULT_COMMAND;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const cwd = this.config.cwd ?? os.tmpdir();

    const buildArgs = (resumeSessionId: string | null): string[] => {
      const args: string[] = ["exec", "--json"];
      if (this.config.model) args.push("--model", this.config.model);
      if (resumeSessionId) args.push("resume", resumeSessionId, "-");
      else args.push("-");
      return args;
    };

    const systemPrompt = buildSystemPrompt(context);
    const userMessage = buildUserMessage(context);
    const stdinPayload = `${systemPrompt}\n\n---\n\n${userMessage}\n`;

    const abort = new AbortController();
    this.activeRuns.set(context.runId, abort);

    const runOnce = (resumeSessionId: string | null) =>
      runCli({
        command,
        args: buildArgs(resumeSessionId),
        cwd,
        stdin: stdinPayload,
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
        log.info({ runId: context.runId }, "codex resume unknown, retrying without it");
        ({ stdout, stderr, exitCode, timedOut } = await runOnce(null));
      }

      if (timedOut) {
        throw new ApiError(504, "ADAPTER_TIMEOUT", `codex-cli timed out after ${timeoutMs}ms`);
      }

      const parsed = parseCodexJsonl(stdout);
      const latencyMs = Math.round(performance.now() - start);

      if (exitCode !== 0 && parsed.summary.length === 0) {
        const msg = parsed.errorMessage || extractFirstLine(stderr) || `codex CLI exited with code ${exitCode}`;
        if (/not\s+logged\s+in|please\s+log\s+in|login\s+required|unauthorized/i.test(msg)) {
          throw new ApiError(502, "ADAPTER_AUTH_FAILED", "codex CLI is not logged in. Run `codex login` on the server.");
        }
        throw new ApiError(502, "ADAPTER_ERROR", `codex-cli error: ${msg}`);
      }

      return {
        success: exitCode === 0 && !parsed.errorMessage,
        tokensIn: parsed.inputTokens,
        tokensOut: parsed.outputTokens,
        latencyMs,
        costCents: 0,
        model: this.config.model || "codex",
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
      throw new ApiError(502, "ADAPTER_ERROR", `codex-cli error: ${msg}`);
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
        error: exitCode === 0 ? stdout.trim() : `codex --version exited ${exitCode}`,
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

interface CodexParsed {
  sessionId: string | null;
  summary: string;
  inputTokens: number;
  outputTokens: number;
  errorMessage: string | null;
}

function parseCodexJsonl(stdout: string): CodexParsed {
  let sessionId: string | null = null;
  let errorMessage: string | null = null;
  let inputTokens = 0;
  let outputTokens = 0;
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
    const type = typeof event.type === "string" ? event.type : "";

    if (type === "thread.started") {
      if (typeof event.thread_id === "string") sessionId = event.thread_id;
      continue;
    }
    if (type === "error") {
      const msg = typeof event.message === "string" ? event.message.trim() : "";
      if (msg) errorMessage = msg;
      continue;
    }
    if (type === "item.completed") {
      const item = event.item as Record<string, unknown> | undefined;
      if (item && item.type === "agent_message" && typeof item.text === "string") {
        messages.push(item.text);
      }
      continue;
    }
    if (type === "turn.completed") {
      const usage = event.usage as Record<string, unknown> | undefined;
      if (usage) {
        if (typeof usage.input_tokens === "number") inputTokens = usage.input_tokens;
        if (typeof usage.output_tokens === "number") outputTokens = usage.output_tokens;
      }
      continue;
    }
    if (type === "turn.failed") {
      const err = event.error as Record<string, unknown> | undefined;
      const msg = err && typeof err.message === "string" ? err.message.trim() : "";
      if (msg) errorMessage = msg;
    }
  }

  return {
    sessionId,
    summary: messages.join("\n\n").trim(),
    inputTokens,
    outputTokens,
    errorMessage,
  };
}

function extractFirstLine(text: string): string | null {
  return text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? null;
}
