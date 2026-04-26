import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  createRule,
  updateRule,
  deleteRule,
  listRules,
  getRule,
  listAlertHistory,
  acknowledgeAlert,
  resolveAlert,
  evaluateRules,
} from "../../services/alerting.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const ruleIdParams = z.object({ orgId: z.string().uuid(), ruleId: z.string().uuid() });
const alertIdParams = z.object({ orgId: z.string().uuid(), alertId: z.string().uuid() });

const ruleTypes = z.enum(["underperformance", "budget_critical", "mission_blocked", "agent_idle"]);
const severities = z.enum(["info", "warning", "critical"]);

const createRuleBody = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  ruleType: ruleTypes,
  severity: severities.default("warning"),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()),
  cooldownMinutes: z.number().int().min(1).max(10080).default(60),
});

const updateRuleBody = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  ruleType: ruleTypes.optional(),
  severity: severities.optional(),
  enabled: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  cooldownMinutes: z.number().int().min(1).max(10080).optional(),
});

const listRulesQuery = z.object({
  ruleType: ruleTypes.optional(),
});

const historyQuery = z.object({
  ruleId: z.string().uuid().optional(),
  ruleType: ruleTypes.optional(),
  severity: severities.optional(),
  acknowledged: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  resolved: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/alerts",
  validate({ params: orgParams }),
  tenantContext,
  async (_req: Request, res: Response) => {
    res.json({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
  },
);

// ── Alert Rules CRUD ───────────────────────────────────────

router.post(
  "/organisations/:orgId/alerts/rules",
  validate({ params: orgParams, body: createRuleBody }),
  tenantContext,
  auditWrite("alert_rule"),
  async (req: Request, res: Response) => {
    const rule = await createRule({ ...req.body, organisationId: req.organisationId! });
    res.status(201).json(rule);
  },
);

router.get(
  "/organisations/:orgId/alerts/rules",
  validate({ params: orgParams, query: listRulesQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { ruleType } = listRulesQuery.parse(req.query);
    const rules = await listRules(req.organisationId!, ruleType);
    res.json({ data: rules });
  },
);

router.get(
  "/organisations/:orgId/alerts/rules/:ruleId",
  validate({ params: ruleIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const { ruleId } = ruleIdParams.parse(req.params);
    const rule = await getRule(ruleId, req.organisationId!);
    res.json(rule);
  },
);

router.patch(
  "/organisations/:orgId/alerts/rules/:ruleId",
  validate({ params: ruleIdParams, body: updateRuleBody }),
  tenantContext,
  auditWrite("alert_rule"),
  async (req: Request, res: Response) => {
    const { ruleId } = ruleIdParams.parse(req.params);
    const rule = await updateRule(ruleId, req.organisationId!, req.body);
    res.json(rule);
  },
);

router.delete(
  "/organisations/:orgId/alerts/rules/:ruleId",
  validate({ params: ruleIdParams }),
  tenantContext,
  auditWrite("alert_rule"),
  async (req: Request, res: Response) => {
    const { ruleId } = ruleIdParams.parse(req.params);
    await deleteRule(ruleId, req.organisationId!);
    res.status(204).end();
  },
);

// ── Alert History ──────────────────────────────────────────

router.get(
  "/organisations/:orgId/alerts/history",
  validate({ params: orgParams, query: historyQuery }),
  tenantContext,
  async (req: Request, res: Response) => {
    const filters = historyQuery.parse(req.query);
    const result = await listAlertHistory({
      ...filters,
      organisationId: req.organisationId!,
    });
    res.json(result);
  },
);

router.post(
  "/organisations/:orgId/alerts/:alertId/acknowledge",
  validate({ params: alertIdParams }),
  tenantContext,
  auditWrite("alert", "acknowledge"),
  async (req: Request, res: Response) => {
    const { alertId } = alertIdParams.parse(req.params);
    const alert = await acknowledgeAlert(alertId, req.organisationId!, req.user!.sub);
    res.json(alert);
  },
);

router.post(
  "/organisations/:orgId/alerts/:alertId/resolve",
  validate({ params: alertIdParams }),
  tenantContext,
  auditWrite("alert", "resolve"),
  async (req: Request, res: Response) => {
    const { alertId } = alertIdParams.parse(req.params);
    const alert = await resolveAlert(alertId, req.organisationId!);
    res.json(alert);
  },
);

// ── Evaluate Rules (trigger) ───────────────────────────────

router.post(
  "/organisations/:orgId/alerts/evaluate",
  validate({ params: orgParams }),
  tenantContext,
  auditWrite("alert", "evaluate"),
  async (req: Request, res: Response) => {
    const result = await evaluateRules(req.organisationId!);
    res.json(result);
  },
);

export default router;
