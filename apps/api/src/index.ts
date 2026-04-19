import { createServer } from "node:http";
import { getEnv } from "./config/index.js";
import { initTelemetry, shutdownTelemetry } from "./telemetry.js";

const env = getEnv();
initTelemetry(env);

import { createApp } from "./server.js";
import { logger } from "./utils/logger.js";
import { initSocketServer } from "./realtime/socket-server.js";
import { startWorkers, stopWorkers } from "./workers/index.js";
if (!process.env.PGLITE_DATA_DIR && env.DATABASE_MODE === "pglite") {
  process.env.PGLITE_DATA_DIR = env.DATABASE_DATA_DIR;
}
const app = createApp();
const httpServer = createServer(app);

initSocketServer(httpServer);
startWorkers();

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
