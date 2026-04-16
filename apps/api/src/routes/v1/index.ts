import { Router } from "express";
import authRouter from "./auth.js";
import organisationsRouter from "./organisations.js";
import agentsRouter from "./agents.js";
import missionsRouter from "./missions.js";
import pulsesRouter from "./pulses.js";
import budgetsRouter from "./budgets.js";
import auditLogsRouter from "./audit-logs.js";
import analyticsRouter from "./analytics.js";
import metricsRouter from "./metrics.js";
import alertsRouter from "./alerts.js";
import notificationsRouter from "./notifications.js";
import emailRouter from "./email.js";
import reportsRouter from "./reports.js";
import workflowRouter from "./workflow.js";
import integrationsRouter from "./integrations.js";

const router = Router();

router.use("/auth", authRouter);
router.use("/organisations", organisationsRouter);
router.use(agentsRouter);
router.use(missionsRouter);
router.use(pulsesRouter);
router.use(budgetsRouter);
router.use(auditLogsRouter);
router.use(analyticsRouter);
router.use(metricsRouter);
router.use(alertsRouter);
router.use(notificationsRouter);
router.use(emailRouter);
router.use(reportsRouter);
router.use(workflowRouter);
router.use(integrationsRouter);

export default router;
