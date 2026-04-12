import pino from "pino";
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
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export const logger = createLogger();
