import { createServer } from "node:http";
import { getEnv } from "./config/index.js";
import { initTelemetry, shutdownTelemetry } from "./telemetry.js";

const env = getEnv();
initTelemetry(env);

import { createApp } from "./server.js";
import { logger } from "./utils/logger.js";
import { initSocketServer } from "./realtime/socket-server.js";
import { startWorkers, stopWorkers } from "./workers/index.js";
import { ensureDevUser } from "./bootstrap/dev-user.js";
if (!process.env.PGLITE_DATA_DIR && env.DATABASE_MODE === "pglite") {
  process.env.PGLITE_DATA_DIR = env.DATABASE_DATA_DIR;
}
const app = createApp();
const httpServer = createServer(app);

initSocketServer(httpServer);
startWorkers();

// Idempotently seed the dev user referenced by the ALLOW_DEV_AUTH bypass
// so that downstream FK constraints (mesh conversations, audit logs…) are
// satisfied. Runs only when dev auth is enabled.
if (env.NODE_ENV !== "production" && env.ALLOW_DEV_AUTH) {
  ensureDevUser().catch((err) => {
    logger.warn({ err }, "Failed to seed dev user — mesh/audit writes may fail");
  });
}

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info(
    { port: env.PORT, host: env.HOST, env: env.NODE_ENV, ws: "/ws" },
    "Orchestrix API started (HTTP + WebSocket)",
  );
});

process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, shutting down");
  await stopWorkers();
  await shutdownTelemetry();
  httpServer.close();
});
