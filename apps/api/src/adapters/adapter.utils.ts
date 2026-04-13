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

      const delay = Math.min(
        opts.baseDelayMs! * 2 ** attempt + Math.random() * 200,
        opts.maxDelayMs!,
      );
      log.warn({ attempt: attempt + 1, delay, error: String(err) }, "retrying adapter call");
      await sleep(delay);
    }
  }

  throw lastError;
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

  parts.push(`\nTrigger: ${context.trigger}`);
  parts.push(`Run ID: ${context.runId}`);
  parts.push(`API endpoint: ${context.apiEndpoint}`);

  return parts.join("\n");
}

export function mapAdapterError(err: unknown, adapterType: string): ApiError {
  if (err instanceof ApiError) return err;

  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes("401") || msg.includes("authentication") || msg.includes("invalid_api_key")) {
    return new ApiError(502, "ADAPTER_AUTH_FAILED", `${adapterType} authentication failed: ${msg}`);
  }
  if (msg.includes("429") || msg.includes("rate")) {
    return new ApiError(429, "ADAPTER_RATE_LIMITED", `${adapterType} rate limited: ${msg}`);
  }
  if (msg.includes("timeout") || msg.includes("ETIMEDOUT")) {
    return new ApiError(504, "ADAPTER_TIMEOUT", `${adapterType} timed out: ${msg}`);
  }

  return new ApiError(502, "ADAPTER_ERROR", `${adapterType} error: ${msg}`);
}
