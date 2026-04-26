import { spawn } from "node:child_process";
import type { PulseContext } from "@orchestrix/shared";
import { ApiError } from "../errors/index.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter");

export interface RetryOptions {
  maxRetries: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

const DEFAULT_RETRY: RetryOptions = {
  maxRetries: 3,
  baseDelayMs: 500,
  maxDelayMs: 10_000,
};

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {},
): Promise<T> {
  const opts = { ...DEFAULT_RETRY, ...options };
  let lastError: unknown;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;

      if (!isRetryable(err)) throw err;
      if (attempt === opts.maxRetries) break;

      // Anthropic (and most providers) return a `retry-after` header on 429
      // telling us exactly when the quota window reopens. Honour it rather
      // than guessing with exponential backoff — critical on OAuth tokens
      // where the real wait can be minutes, not seconds.
      const retryAfterMs = extractRetryAfterMs(err);
      const delay = retryAfterMs ?? Math.min(
        opts.baseDelayMs! * 2 ** attempt + Math.random() * 200,
        opts.maxDelayMs!,
      );
      log.warn({ attempt: attempt + 1, delay, fromHeader: !!retryAfterMs, error: String(err) }, "retrying adapter call");
      await sleep(delay);
    }
  }

  throw lastError;
}

/**
 * Extracts a retry-after delay from provider SDK errors. Anthropic's SDK
 * exposes the header on `err.headers['retry-after']` or in the error body;
 * OpenAI does the same. Returns null if not found, capped at 5 minutes to
 * avoid a stuck pulse if the provider misreports.
 */
function extractRetryAfterMs(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const e = err as {
    status?: number;
    headers?: Record<string, string | string[] | undefined>;
    response?: { headers?: { get?: (k: string) => string | null } };
  };
  if (e.status !== 429 && e.status !== 529 && e.status !== 503) return null;

  let raw: string | undefined;
  const h = e.headers;
  if (h) {
    const v = h["retry-after"] ?? h["Retry-After"];
    raw = Array.isArray(v) ? v[0] : v;
  }
  if (!raw && typeof e.response?.headers?.get === "function") {
    raw = e.response.headers.get("retry-after") ?? undefined;
  }
  if (!raw) return null;

  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0) return Math.min(n * 1000, 5 * 60_000);

  const date = Date.parse(raw);
  if (!Number.isNaN(date)) {
    return Math.max(0, Math.min(date - Date.now(), 5 * 60_000));
  }
  return null;
}

export async function withTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  if (timeoutMs <= 0) return fn();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const result = await fn();
    return result;
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      throw new ApiError(504, "ADAPTER_TIMEOUT", `Adapter call timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isRetryable(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 429 || err.status >= 500;
  }
  const msg = String(err);
  return (
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("rate") ||
    msg.includes("overloaded") ||
    msg.includes("529") ||
    msg.includes("503")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function buildSystemPrompt(context: PulseContext): string {
  const parts: string[] = [];
  parts.push(`You are agent ${context.agentId} operating within organisation ${context.organisationId}.`);

  if (context.mission) {
    parts.push(`\nCurrent mission: ${context.mission.title}`);
    if (context.mission.description) {
      parts.push(`Description: ${context.mission.description}`);
    }
    parts.push(`Status: ${context.mission.status} | Priority: ${context.mission.priority}`);
  }

  if (context.knowledge && context.knowledge.totalChunks > 0) {
    parts.push(`\n--- Knowledge Context (${context.knowledge.totalChunks} sources, ${context.knowledge.totalTokens} tokens) ---`);
    parts.push(context.knowledge.context);
    parts.push("--- End Knowledge Context ---");
  }

  parts.push(`\nTrigger: ${context.trigger}`);
  parts.push(`Run ID: ${context.runId}`);
  parts.push(`API endpoint: ${context.apiEndpoint}`);

  return parts.join("\n");
}

/**
 * Spawns a CLI child process, wires stdin/stdout/stderr, enforces a timeout,
 * and resolves with the captured streams + exit code. Shared by every *-cli
 * adapter so they all kill/graceful/env-clean identically.
 */
export interface RunCliOptions {
  command: string;
  args: string[];
  cwd: string;
  stdin?: string;
  timeoutMs: number;
  /**
   * After SIGTERM on timeout/abort, wait this long for the process to exit
   * cleanly before escalating to SIGKILL. Defaults to 5 seconds.
   */
  graceMs?: number;
  signal?: AbortSignal;
  /** Strip these env vars before spawning (e.g. ANTHROPIC_API_KEY). */
  stripEnv?: string[];
  /**
   * Streaming callback invoked for every stdout/stderr chunk. Optional —
   * callers that only need the final buffered output can omit it.
   */
  onLog?: (stream: "stdout" | "stderr", chunk: string) => void;
}

export interface RunCliResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  killed: boolean;
}

const DEFAULT_GRACE_MS = 5_000;

/**
 * Detects the "the session you tried to resume doesn't exist" family of
 * errors across Claude / Codex / Gemini CLIs. When true, callers should
 * clear their stored sessionId and retry without `--resume`.
 */
export function isUnknownSessionError(stdout: string, stderr: string): boolean {
  const haystack = `${stdout}\n${stderr}`;
  return /no\s+conversation\s+found\s+with\s+session\s+id|unknown\s+(session|thread)|session\s+.+\s+not\s+found|thread\s+.+\s+not\s+found|conversation\s+.+\s+not\s+found|missing\s+rollout\s+path\s+for\s+thread|cannot\s+resume|failed\s+to\s+resume|resume\s+.+\s+not\s+found/i.test(
    haystack,
  );
}

export function runCli(opts: RunCliOptions): Promise<RunCliResult> {
  return new Promise((resolve, reject) => {
    const env: NodeJS.ProcessEnv = {};
    const strip = new Set(opts.stripEnv ?? []);
    for (const [k, v] of Object.entries(process.env)) {
      if (strip.has(k)) continue;
      env[k] = v;
    }

    const child = spawn(opts.command, opts.args, {
      cwd: opts.cwd,
      env,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let killed = false;
    let graceTimer: NodeJS.Timeout | null = null;
    const grace = opts.graceMs ?? DEFAULT_GRACE_MS;

    const escalateKill = (reason: "timeout" | "abort") => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      if (reason === "timeout") timedOut = true;
      // Escalate to SIGKILL if the process hasn't exited after the grace
      // window — some CLIs ignore SIGTERM when stdin is still open.
      graceTimer = setTimeout(() => {
        try {
          if (child.exitCode == null && child.signalCode == null) {
            child.kill("SIGKILL");
            killed = true;
          }
        } catch {
          // ignore
        }
      }, grace);
    };

    const killTimer = setTimeout(() => escalateKill("timeout"), opts.timeoutMs);

    const onAbort = () => escalateKill("abort");
    opts.signal?.addEventListener("abort", onAbort, { once: true });

    child.stdout.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stdout += text;
      opts.onLog?.("stdout", text);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr += text;
      opts.onLog?.("stderr", text);
    });

    child.on("error", (err) => {
      clearTimeout(killTimer);
      if (graceTimer) clearTimeout(graceTimer);
      opts.signal?.removeEventListener("abort", onAbort);
      reject(err);
    });

    child.on("close", (code) => {
      clearTimeout(killTimer);
      if (graceTimer) clearTimeout(graceTimer);
      opts.signal?.removeEventListener("abort", onAbort);
      resolve({ stdout, stderr, exitCode: code, timedOut, killed });
    });

    if (opts.stdin !== undefined) {
      if (opts.stdin.length > 0) {
        child.stdin.write(opts.stdin, "utf8", () => child.stdin.end());
      } else {
        child.stdin.end();
      }
    }
  });
}

export function mapAdapterError(err: unknown, adapterType: string, config?: { authType?: string }): ApiError {
  if (err instanceof ApiError) return err;

  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes("401") || msg.includes("authentication") || msg.includes("invalid_api_key")) {
    return new ApiError(502, "ADAPTER_AUTH_FAILED", `${adapterType} authentication failed: ${msg}`);
  }
  if (msg.includes("429") || msg.includes("rate")) {
    const retryAfterMs = extractRetryAfterMs(err);
    const retryAfterMin = retryAfterMs ? Math.ceil(retryAfterMs / 60_000) : null;
    // OAuth tokens (Claude Pro) have much tighter quotas than API keys and
    // the error message should reflect that so users know where to look.
    const humanMsg = config?.authType === "oauth"
      ? `Quota de ton abonnement Claude Pro atteint${retryAfterMin ? `, réessaie dans ~${retryAfterMin} min` : ""}. Les abonnements Pro ont un quota partagé avec Claude Code et ne sont pas faits pour alimenter une app en continu.`
      : `${adapterType} rate limit atteint${retryAfterMin ? `, réessaie dans ~${retryAfterMin} min` : ""}. Vérifie tes quotas chez le provider.`;
    return new ApiError(429, "ADAPTER_RATE_LIMITED", humanMsg);
  }
  if (msg.includes("timeout") || msg.includes("ETIMEDOUT")) {
    return new ApiError(504, "ADAPTER_TIMEOUT", `${adapterType} timed out: ${msg}`);
  }

  return new ApiError(502, "ADAPTER_ERROR", `${adapterType} error: ${msg}`);
}
