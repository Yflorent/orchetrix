import os from "node:os";
import type {
  PulseContext,
  PulseResult,
  AdapterHealthStatus,
  ClaudeCliAdapterConfig,
} from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { buildSystemPrompt, runCli, isUnknownSessionError } from "./adapter.utils.js";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";
import { buildSkillsDir, type SkillsDir } from "../services/skills.js";

const log = createLogger("adapter:claude-cli");

const DEFAULT_COMMAND = "claude";
const DEFAULT_TIMEOUT_MS = 180_000;

/**
 * Spawns the locally-installed `claude` CLI and drives a one-shot exchange
 * via `--print -` (read prompt from stdin) with stream-json output.
 *
 * Why this adapter exists: the HTTP SDK route requires either an API key
 * ($) or an OAuth token with strict quotas. The `claude` CLI already knows
 * how to authenticate via the user's Claude Code / Claude Pro login and
 * transparently refreshes its token, respecting the subscription's actual
 * quotas without us having to pull HTTP retry-after headers around. The
 * downside is that Orchestrix must run on a host where `claude login` has
 * already happened, which is fine for self-hosted / dev usage.
 */
export class ClaudeCliAdapter implements AgentAdapter {
  readonly type = "claude-cli" as const;
  private config: ClaudeCliAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: ClaudeCliAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    // No persistent state — each execute spawns a fresh CLI. We still log
    // here for parity with the HTTP adapter and to surface misconfiguration.
    log.info({ command: this.config.command ?? DEFAULT_COMMAND }, "claude-cli adapter ready");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    const start = performance.now();
    const command = this.config.command ?? DEFAULT_COMMAND;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const cwd = this.config.cwd ?? os.tmpdir();

    // Materialise this agent's skills into a tmp dir. Even if the agent has
    // zero skills we still get a valid dir back (empty .claude/skills/) —
    // we only pass --add-dir when there's something in it to keep the CLI
    // arg list tight.
    let skillsDir: SkillsDir | null = null;
    try {
      skillsDir = await buildSkillsDir(context.agentId);
    } catch (err) {
      log.warn({ err, agentId: context.agentId }, "skills dir build failed, continuing without");
    }

    const buildArgs = (resumeSessionId: string | null): string[] => {
      const args: string[] = [
        "--print", "-",
        "--output-format", "stream-json",
        "--verbose",
      ];
      if (resumeSessionId) args.push("--resume", resumeSessionId);
      if (this.config.model) args.push("--model", this.config.model);
      if (this.config.maxTurns && this.config.maxTurns > 0) {
        args.push("--max-turns", String(this.config.maxTurns));
      }
      if (skillsDir && skillsDir.skills.length > 0) {
        args.push("--add-dir", skillsDir.dir);
      }
      return args;
    };

    const systemPrompt = buildSystemPrompt(context);
    const userMessage = buildUserMessage(context);
    const stdinPayload = `${systemPrompt}\n\n---\n\n${userMessage}\n`;

    const abort = new AbortController();
    this.activeRuns.set(context.runId, abort);

    const runOnce = async (resumeSessionId: string | null) =>
      runCli({
        command,
        args: buildArgs(resumeSessionId),
        cwd,
        stdin: stdinPayload,
        timeoutMs,
        signal: abort.signal,
        stripEnv: ["ANTHROPIC_API_KEY"],
        onLog: context.onLog,
      });

    try {
      let { stdout, stderr, exitCode } = await runOnce(context.resumeSessionId ?? null);

      // Stale resume: the stored session may have been garbage-collected by
      // the CLI. Detect + retry once from a fresh session rather than
      // surfacing the error to the user.
      if (
        context.resumeSessionId &&
        exitCode !== 0 &&
        isUnknownSessionError(stdout, stderr)
      ) {
        log.info({ runId: context.runId, sessionId: context.resumeSessionId }, "resume session unknown, retrying without it");
        ({ stdout, stderr, exitCode } = await runOnce(null));
      }

      const parsed = parseStreamJson(stdout);
      const latencyMs = Math.round(performance.now() - start);

      if (exitCode !== 0 && !parsed.finalResult) {
        const msg = extractErrorMessage(stderr || stdout) || `claude CLI exited with code ${exitCode}`;
        throw new ApiError(502, "ADAPTER_ERROR", `claude-cli error: ${msg}`);
      }

      const success = parsed.finalResult ? parsed.subtype === "success" : parsed.text.length > 0;
      if (parsed.isAuthRequired) {
        throw new ApiError(502, "ADAPTER_AUTH_FAILED", "claude CLI is not logged in. Run `claude login` on the server.");
      }

      return {
        success,
        tokensIn: parsed.inputTokens,
        tokensOut: parsed.outputTokens,
        latencyMs,
        costCents: Math.round((parsed.costUsd ?? 0) * 100 * 100) / 100,
        model: parsed.model || "claude-code",
        output: parsed.text,
        sessionId: parsed.sessionId,
        billingType: "subscription",
        metadata: {
          sessionId: parsed.sessionId,
          subtype: parsed.subtype,
        },
      };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      throw new ApiError(502, "ADAPTER_ERROR", `claude-cli error: ${msg}`);
    } finally {
      this.activeRuns.delete(context.runId);
      if (skillsDir) {
        await skillsDir.cleanup();
      }
    }
  }

  async cancel(runId: string): Promise<void> {
    const controller = this.activeRuns.get(runId);
    if (controller) {
      controller.abort();
      this.activeRuns.delete(runId);
      log.info({ runId }, "claude-cli run cancelled");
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
      if (exitCode !== 0) {
        return { healthy: false, latencyMs: Math.round(performance.now() - start), error: `claude --version exited ${exitCode}` };
      }
      return { healthy: true, latencyMs: Math.round(performance.now() - start), error: stdout.trim() };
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

interface StreamJsonResult {
  sessionId: string | null;
  model: string;
  subtype: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  finalResult: Record<string, unknown> | null;
  isAuthRequired: boolean;
}

function parseStreamJson(stdout: string): StreamJsonResult {
  let sessionId: string | null = null;
  let model = "";
  let subtype = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd: number | null = null;
  let finalResult: Record<string, unknown> | null = null;
  const assistantTexts: string[] = [];
  let isAuthRequired = false;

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

    if (type === "system" && event.subtype === "init") {
      if (typeof event.session_id === "string") sessionId = event.session_id;
      if (typeof event.model === "string") model = event.model;
      continue;
    }

    if (type === "assistant") {
      const message = event.message as Record<string, unknown> | undefined;
      const content = Array.isArray(message?.content) ? message.content : [];
      for (const entry of content) {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
        const block = entry as Record<string, unknown>;
        if (block.type === "text" && typeof block.text === "string") {
          assistantTexts.push(block.text);
        }
      }
      continue;
    }

    if (type === "result") {
      finalResult = event;
      if (typeof event.subtype === "string") subtype = event.subtype;
      if (typeof event.session_id === "string") sessionId = event.session_id;
      const usage = event.usage as Record<string, unknown> | undefined;
      if (usage) {
        if (typeof usage.input_tokens === "number") inputTokens = usage.input_tokens;
        if (typeof usage.output_tokens === "number") outputTokens = usage.output_tokens;
      }
      if (typeof event.total_cost_usd === "number") costUsd = event.total_cost_usd;

      const result = typeof event.result === "string" ? event.result : "";
      if (/not\s+logged\s+in|please\s+log\s+in|claude\s+login/i.test(result)) {
        isAuthRequired = true;
      }
    }
  }

  const text =
    typeof finalResult?.result === "string" && (finalResult.result as string).trim().length > 0
      ? (finalResult.result as string)
      : assistantTexts.join("\n\n");

  return {
    sessionId,
    model,
    subtype,
    text: text.trim(),
    inputTokens,
    outputTokens,
    costUsd,
    finalResult,
    isAuthRequired,
  };
}

function extractErrorMessage(text: string): string | null {
  const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  return firstLine ?? null;
}
