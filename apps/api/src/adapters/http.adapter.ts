import type { PulseContext, PulseResult, AdapterHealthStatus, HttpAdapterConfig } from "@orchestrix/shared";
import type { AgentAdapter } from "./adapter.interface.js";
import { withRetry, withTimeout, mapAdapterError } from "./adapter.utils.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("adapter:http");

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_METHOD = "POST";

export class HttpAdapter implements AgentAdapter {
  readonly type = "http" as const;
  private config: HttpAdapterConfig;
  private activeRuns = new Map<string, AbortController>();

  constructor(config: HttpAdapterConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    log.info({ url: this.config.url }, "HTTP adapter connected");
  }

  async execute(context: PulseContext): Promise<PulseResult> {
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxRetries = this.config.maxRetries ?? DEFAULT_MAX_RETRIES;
    const method = this.config.method ?? DEFAULT_METHOD;

    const controller = new AbortController();
    this.activeRuns.set(context.runId, controller);

    const body = this.config.bodyTemplate
      ? interpolateTemplate(this.config.bodyTemplate, context)
      : JSON.stringify({
          runId: context.runId,
          agentId: context.agentId,
          organisationId: context.organisationId,
          trigger: context.trigger,
          mission: context.mission ?? null,
          apiEndpoint: context.apiEndpoint,
          environment: context.environment,
        });

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${context.apiToken}`,
      ...this.config.headers,
    };

    const start = performance.now();

    try {
      const response = await withTimeout(
        () =>
          withRetry(
            () =>
              fetch(this.config.url, {
                method,
                headers,
                body: method !== "GET" ? body : undefined,
                signal: controller.signal,
              }),
            { maxRetries },
          ),
        timeoutMs,
      );

      const latencyMs = Math.round(performance.now() - start);
      const responseBody = await response.text();

      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(responseBody);
      } catch {
        parsed = { raw: responseBody };
      }

      const tokensIn = extractNumber(parsed, this.config.responseTokenPath ? `${this.config.responseTokenPath}.input` : "tokensIn");
      const tokensOut = extractNumber(parsed, this.config.responseTokenPath ? `${this.config.responseTokenPath}.output` : "tokensOut");

      log.info({ runId: context.runId, status: response.status, latencyMs }, "HTTP execution complete");

      return {
        success: response.ok,
        tokensIn,
        tokensOut,
        latencyMs,
        costCents: 0,
        model: "http",
        output: typeof parsed.output === "string" ? parsed.output : responseBody,
        error: response.ok ? undefined : `HTTP ${response.status}: ${responseBody}`,
        metadata: { statusCode: response.status, headers: Object.fromEntries(response.headers.entries()) },
      };
    } catch (err) {
      log.error({ runId: context.runId, error: String(err) }, "HTTP execution failed");
      throw mapAdapterError(err, "http");
    } finally {
      this.activeRuns.delete(context.runId);
    }
  }

  async cancel(runId: string): Promise<void> {
    const controller = this.activeRuns.get(runId);
    if (controller) {
      controller.abort();
      this.activeRuns.delete(runId);
      log.info({ runId }, "HTTP run cancelled");
    }
  }

  async disconnect(): Promise<void> {
    for (const [, controller] of this.activeRuns) {
      controller.abort();
    }
    this.activeRuns.clear();
    log.info("HTTP adapter disconnected");
  }

  async healthCheck(): Promise<AdapterHealthStatus> {
    const start = performance.now();
    try {
      const response = await fetch(this.config.url, {
        method: "HEAD",
        signal: AbortSignal.timeout(5000),
      });
      return {
        healthy: response.ok,
        latencyMs: Math.round(performance.now() - start),
        error: response.ok ? undefined : `HTTP ${response.status}`,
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

function interpolateTemplate(template: string, context: PulseContext): string {
  return template
    .replace(/\{\{runId\}\}/g, context.runId)
    .replace(/\{\{agentId\}\}/g, context.agentId)
    .replace(/\{\{organisationId\}\}/g, context.organisationId)
    .replace(/\{\{trigger\}\}/g, context.trigger)
    .replace(/\{\{apiEndpoint\}\}/g, context.apiEndpoint)
    .replace(/\{\{missionId\}\}/g, context.mission?.id ?? "")
    .replace(/\{\{missionTitle\}\}/g, context.mission?.title ?? "");
}

function extractNumber(obj: Record<string, unknown>, path: string): number {
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === "object") {
      current = (current as Record<string, unknown>)[part];
    } else {
      return 0;
    }
  }
  return typeof current === "number" ? current : 0;
}
