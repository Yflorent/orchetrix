import { createServer } from "node:http";
import { createApp } from "./server.js";
import { getEnv } from "./config/index.js";
import { logger } from "./utils/logger.js";
import { initSocketServer } from "./realtime/socket-server.js";
import { startDigestScheduler } from "./email/service.js";

const env = getEnv();
const app = createApp();
const httpServer = createServer(app);

initSocketServer(httpServer);
startDigestScheduler();

httpServer.listen(env.PORT, env.HOST, () => {
  logger.info(
    { port: env.PORT, host: env.HOST, env: env.NODE_ENV, ws: "/ws" },
    "Orchestrix API started (HTTP + WebSocket)",
  );
});
