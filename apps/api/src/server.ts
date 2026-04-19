import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { getEnv } from "./config/index.js";
import { requestId } from "./utils/request-id.js";
import { logger } from "./utils/logger.js";
import { createRateLimiter, errorHandler, auditTrail } from "./middleware/index.js";
import { getPrometheusExporter, Sentry } from "./telemetry.js";
import routes from "./routes/index.js";

export function createApp() {
  const env = getEnv();
  const app = express();

  app.use(requestId);

  app.use(
    pinoHttp({
      logger,
      customProps(req) {
        return { requestId: req.requestId };
      },
    }),
  );

  app.use(helmet());

  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(",").map((o) => o.trim()),
      credentials: true,
    }),
  );

  app.use(createRateLimiter());

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use(auditTrail);

  app.get("/metrics", (req, res) => {
    const exporter = getPrometheusExporter();
    if (!exporter) {
      res.status(404).json({ error: "Metrics not enabled. Set OTEL_ENABLED=true" });
      return;
    }
    exporter.getMetricsRequestHandler(req, res);
  });

  app.use(routes);

  Sentry.setupExpressErrorHandler(app, {});
  app.use(errorHandler);

  return app;
}
