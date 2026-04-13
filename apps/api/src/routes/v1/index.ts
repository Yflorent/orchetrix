import { Router } from "express";
import authRouter from "./auth.js";
import organisationsRouter from "./organisations.js";
import agentsRouter from "./agents.js";
import missionsRouter from "./missions.js";
import pulsesRouter from "./pulses.js";
import budgetsRouter from "./budgets.js";
import auditLogsRouter from "./audit-logs.js";

const router = Router();

router.use("/auth", authRouter);
router.use("/organisations", organisationsRouter);
router.use(agentsRouter);
router.use(missionsRouter);
router.use(pulsesRouter);
router.use(budgetsRouter);
router.use(auditLogsRouter);

export default router;
