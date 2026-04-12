import { createApp } from "./server.js";
import { getEnv } from "./config/index.js";
import { logger } from "./utils/logger.js";

const env = getEnv();
const app = createApp();

app.listen(env.PORT, env.HOST, () => {
  logger.info(
    { port: env.PORT, host: env.HOST, env: env.NODE_ENV },
    "Orchestrix API started",
  );
});
