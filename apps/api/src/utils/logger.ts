import pino from "pino";
import { trace, context } from "@opentelemetry/api";
import { getEnv } from "../config/index.js";

export function createLogger(name?: string) {
  const env = getEnv();
  return pino({
    name: name ?? "orchestrix-api",
    level: env.LOG_LEVEL,
    transport:
      env.NODE_ENV === "development"
        ? { target: "pino/file", options: { destination: 1 } }
        : undefined,
    formatters: {
      level(label) {
        return { level: label };
      },
    },
    mixin() {
      const span = trace.getSpan(context.active());
      if (!span) return {};
      const ctx = span.spanContext();
      return { traceId: ctx.traceId, spanId: ctx.spanId };
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export const logger = createLogger();
