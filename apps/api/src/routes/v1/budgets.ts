import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validation.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  checkBudget,
  checkOrgBudget,
  setBudget,
  setOrgBudget,
  trackSpend,
  getAgentCostHistory,
  getOrganisationCosts,
  resetMonthlyBudgets,
} from "../../services/budget.js";
import { emitBudgetUpdate } from "../../realtime/socket-server.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const agentIdParams = z.object({ id: z.string().uuid() });
const orgIdParams = z.object({ orgId: z.string().uuid() });

const updateBudgetSchema = z.object({
  monthlyCents: z.number().int().min(0).optional(),
  alertThreshold: z.number().int().min(1).max(100).optional(),
  pauseThreshold: z.number().int().min(1).max(200).optional(),
});

const trackSpendSchema = z.object({
  costCents: z.number().int().min(1),
});

const costHistoryQuery = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

router.use(authenticate);

router.get(
  "/organisations/:orgId/budgets",
  validate({ params: orgIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const result = await getOrganisationCosts(req.organisationId!);
    res.json(result);
  },
);

router.get(
  "/organisations/:orgId/budget",
  validate({ params: orgIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const result = await checkOrgBudget(req.organisationId!);
    res.json(result);
  },
);

router.patch(
  "/organisations/:orgId/budget",
  validate({ params: orgIdParams, body: updateBudgetSchema }),
  tenantContext,
  auditWrite("budget", "org-update"),
  async (req: Request, res: Response) => {
    const result = await setOrgBudget(req.organisationId!, req.body);
    emitBudgetUpdate(req.organisationId!, {
      orgId: req.organisationId!,
      spentCents: result.spentCents,
      monthlyCents: result.monthlyCents,
      percentUsed: result.monthlyCents > 0
        ? Math.round((result.spentCents / result.monthlyCents) * 100)
        : 0,
      period: result.period,
    });
    res.json(result);
  },
);

// GET /agents/:id/budget
router.get(
  "/agents/:id/budget",
  validate({ params: agentIdParams }),
  async (req: Request, res: Response) => {
    const { id } = agentIdParams.parse(req.params);
    const result = await checkBudget(id);
    res.json(result);
  },
);

// PATCH /agents/:id/budget
router.patch(
  "/agents/:id/budget",
  validate({ params: agentIdParams, body: updateBudgetSchema }),
  auditWrite("budget"),
  async (req: Request, res: Response) => {
    const { id } = agentIdParams.parse(req.params);
    const result = await setBudget(id, req.body);
    res.json(result);
  },
);

// POST /agents/:id/budget/spend
router.post(
  "/agents/:id/budget/spend",
  validate({ params: agentIdParams, body: trackSpendSchema }),
  auditWrite("budget", "spend"),
  async (req: Request, res: Response) => {
    const { id } = agentIdParams.parse(req.params);
    const result = await trackSpend(id, req.body.costCents);
    res.json(result);
  },
);

// GET /agents/:id/costs
router.get(
  "/agents/:id/costs",
  validate({ params: agentIdParams, query: costHistoryQuery }),
  async (req: Request, res: Response) => {
    const { id } = agentIdParams.parse(req.params);
    const { period } = costHistoryQuery.parse(req.query);
    const costs = await getAgentCostHistory(id, period);
    res.json({ data: costs });
  },
);

// GET /organisations/:orgId/costs
router.get(
  "/organisations/:orgId/costs",
  validate({ params: orgIdParams }),
  tenantContext,
  async (req: Request, res: Response) => {
    const result = await getOrganisationCosts(req.organisationId!);
    res.json(result);
  },
);

// POST /budgets/reset (admin utility for monthly reset)
router.post(
  "/budgets/reset",
  auditWrite("budget", "reset"),
  async (_req: Request, res: Response) => {
    const result = await resetMonthlyBudgets();
    res.json(result);
  },
);

export default router;
