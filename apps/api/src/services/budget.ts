import { eq, and, sql } from "drizzle-orm";
import { getDatabase, agents, agentBudgets, agentCosts, organisationBudgets } from "@orchestrix/db";
import { ApiError } from "../errors/index.js";

function currentPeriod(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${month}`;
}

export async function getOrCreateBudget(agentId: string) {
  const db = getDatabase();
  const period = currentPeriod();

  const [existing] = await db
    .select()
    .from(agentBudgets)
    .where(and(eq(agentBudgets.agentId, agentId), eq(agentBudgets.period, period)))
    .limit(1);

  if (existing) return existing;

  const [agent] = await db
    .select({ budgetMonthlyCents: agents.budgetMonthlyCents })
    .from(agents)
    .where(eq(agents.id, agentId))
    .limit(1);

  if (!agent) {
    throw ApiError.notFound("AGENT_NOT_FOUND", "Agent not found");
  }

  const [created] = await db
    .insert(agentBudgets)
    .values({
      agentId,
      monthlyCents: agent.budgetMonthlyCents,
      spentCents: 0,
      alertThreshold: 80,
      pauseThreshold: 100,
      period,
    })
    .returning();

  return created!;
}

export async function getOrCreateOrgBudget(organisationId: string) {
  const db = getDatabase();
  const period = currentPeriod();

  const [existing] = await db
    .select()
    .from(organisationBudgets)
    .where(and(
      eq(organisationBudgets.organisationId, organisationId),
      eq(organisationBudgets.period, period),
    ))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(organisationBudgets)
    .values({
      organisationId,
      period,
      monthlyCents: 0,
      spentCents: 0,
      alertThreshold: 80,
      pauseThreshold: 100,
    })
    .returning();

  return created!;
}

export async function setBudget(
  agentId: string,
  opts: { monthlyCents?: number; alertThreshold?: number; pauseThreshold?: number },
) {
  const db = getDatabase();
  const budget = await getOrCreateBudget(agentId);

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (opts.monthlyCents !== undefined) updates.monthlyCents = opts.monthlyCents;
  if (opts.alertThreshold !== undefined) updates.alertThreshold = opts.alertThreshold;
  if (opts.pauseThreshold !== undefined) updates.pauseThreshold = opts.pauseThreshold;

  if (opts.monthlyCents !== undefined) {
    await db
      .update(agents)
      .set({ budgetMonthlyCents: opts.monthlyCents, updatedAt: new Date() })
      .where(eq(agents.id, agentId));
  }

  const [updated] = await db
    .update(agentBudgets)
    .set(updates)
    .where(eq(agentBudgets.id, budget.id))
    .returning();

  return updated!;
}

export async function setOrgBudget(
  organisationId: string,
  opts: { monthlyCents?: number; alertThreshold?: number; pauseThreshold?: number },
) {
  const orgBudget = await getOrCreateOrgBudget(organisationId);

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (opts.monthlyCents !== undefined) updates.monthlyCents = opts.monthlyCents;
  if (opts.alertThreshold !== undefined) updates.alertThreshold = opts.alertThreshold;
  if (opts.pauseThreshold !== undefined) updates.pauseThreshold = opts.pauseThreshold;

  const db = getDatabase();
  const [updated] = await db
    .update(organisationBudgets)
    .set(updates)
    .where(eq(organisationBudgets.id, orgBudget.id))
    .returning();

  return updated!;
}

export interface BudgetUpdateResult {
  budget: typeof agentBudgets.$inferSelect;
  orgBudget: typeof organisationBudgets.$inferSelect;
  percentUsed: number;
  orgPercentUsed: number;
  alert: "warning" | "critical" | null;
  isPaused: boolean;
  alerts: BudgetAlert[];
}

export interface BudgetAlert {
  orgId: string;
  level: "warning" | "critical";
  percentUsed: number;
  message: string;
  agentId?: string;
  agentName?: string;
}

export async function trackSpend(agentId: string, costCents: number): Promise<BudgetUpdateResult> {
  const db = getDatabase();
  const budget = await getOrCreateBudget(agentId);

  const newSpent = budget.spentCents + costCents;

  const [updated] = await db
    .update(agentBudgets)
    .set({ spentCents: newSpent, updatedAt: new Date() })
    .where(eq(agentBudgets.id, budget.id))
    .returning();

  await db
    .update(agents)
    .set({ spentMonthlyCents: newSpent, updatedAt: new Date() })
    .where(eq(agents.id, agentId));

  const [agent] = await db
    .select({ organisationId: agents.organisationId, name: agents.name })
    .from(agents)
    .where(eq(agents.id, agentId))
    .limit(1);

  const orgBudget = await getOrCreateOrgBudget(agent!.organisationId);
  const [updatedOrgBudget] = await db
    .update(organisationBudgets)
    .set({
      spentCents: orgBudget.spentCents + costCents,
      updatedAt: new Date(),
    })
    .where(eq(organisationBudgets.id, orgBudget.id))
    .returning();

  const percentUsed = budget.monthlyCents > 0
    ? Math.round((newSpent / budget.monthlyCents) * 100)
    : 0;

  const orgPercentUsed = updatedOrgBudget!.monthlyCents > 0
    ? Math.round((updatedOrgBudget!.spentCents / updatedOrgBudget!.monthlyCents) * 100)
    : 0;

  let alert: "warning" | "critical" | null = null;
  const alerts: BudgetAlert[] = [];

  if (budget.monthlyCents > 0 && percentUsed >= budget.pauseThreshold) {
    alert = "critical";
    await db
      .update(agents)
      .set({
        pauseReason: "Budget exceeded — auto-paused",
        pausedAt: new Date(),
        status: "paused",
        updatedAt: new Date(),
      })
      .where(eq(agents.id, agentId));
    alerts.push({
      orgId: agent!.organisationId,
      level: "critical",
      percentUsed,
      message: `Agent ${agent!.name} budget exhausted (${percentUsed}%)`,
      agentId,
      agentName: agent!.name,
    });
  } else if (budget.monthlyCents > 0 && percentUsed >= budget.alertThreshold) {
    alert = "warning";
    alerts.push({
      orgId: agent!.organisationId,
      level: "warning",
      percentUsed,
      message: `Agent ${agent!.name} budget at ${percentUsed}%`,
      agentId,
      agentName: agent!.name,
    });
  }

  if (updatedOrgBudget!.monthlyCents > 0 && orgPercentUsed >= updatedOrgBudget!.pauseThreshold) {
    alerts.push({
      orgId: agent!.organisationId,
      level: "critical",
      percentUsed: orgPercentUsed,
      message: `Organisation budget exhausted (${orgPercentUsed}%)`,
    });
  } else if (updatedOrgBudget!.monthlyCents > 0 && orgPercentUsed >= updatedOrgBudget!.alertThreshold) {
    alerts.push({
      orgId: agent!.organisationId,
      level: "warning",
      percentUsed: orgPercentUsed,
      message: `Organisation budget at ${orgPercentUsed}%`,
    });
  }

  return {
    budget: updated!,
    orgBudget: updatedOrgBudget!,
    percentUsed,
    orgPercentUsed,
    alert,
    isPaused: alert === "critical",
    alerts,
  };
}

export async function checkBudget(agentId: string) {
  const budget = await getOrCreateBudget(agentId);
  const remaining = Math.max(0, budget.monthlyCents - budget.spentCents);
  const percentUsed = budget.monthlyCents > 0
    ? Math.round((budget.spentCents / budget.monthlyCents) * 100)
    : 0;
  const isPaused = budget.monthlyCents > 0 && percentUsed >= budget.pauseThreshold;

  return {
    agentId,
    period: budget.period,
    monthlyCents: budget.monthlyCents,
    spentCents: budget.spentCents,
    remaining,
    percentUsed,
    alertThreshold: budget.alertThreshold,
    pauseThreshold: budget.pauseThreshold,
    isPaused,
  };
}

export async function checkOrgBudget(organisationId: string) {
  const orgBudget = await getOrCreateOrgBudget(organisationId);
  const remaining = Math.max(0, orgBudget.monthlyCents - orgBudget.spentCents);
  const percentUsed = orgBudget.monthlyCents > 0
    ? Math.round((orgBudget.spentCents / orgBudget.monthlyCents) * 100)
    : 0;

  return {
    organisationId,
    period: orgBudget.period,
    monthlyCents: orgBudget.monthlyCents,
    spentCents: orgBudget.spentCents,
    remaining,
    percentUsed,
    alertThreshold: orgBudget.alertThreshold,
    pauseThreshold: orgBudget.pauseThreshold,
  };
}

export type BudgetDecision = {
  action: "allow" | "downgrade" | "require_approval";
  reason: string;
  originalModel?: string;
  downgradeModel?: string;
};

const CHEAPEST_MODELS: Record<string, string> = {
  claude: "claude-haiku-4-5-20251001",
  gemini: "gemini-2.0-flash",
};

export async function evaluateBudget(agentId: string, orgId: string, adapterType: string): Promise<BudgetDecision> {
  const agentBudget = await getOrCreateBudget(agentId);
  const orgBudget = await getOrCreateOrgBudget(orgId);

  const agentPercent = agentBudget.monthlyCents > 0
    ? Math.round((agentBudget.spentCents / agentBudget.monthlyCents) * 100)
    : 0;

  const orgPercent = orgBudget.monthlyCents > 0
    ? Math.round((orgBudget.spentCents / orgBudget.monthlyCents) * 100)
    : 0;

  if (agentBudget.monthlyCents > 0 && agentPercent >= agentBudget.pauseThreshold) {
    return { action: "require_approval", reason: "Agent budget exhausted" };
  }

  if (orgBudget.monthlyCents > 0 && orgPercent >= orgBudget.pauseThreshold) {
    return { action: "require_approval", reason: "Organisation budget exhausted" };
  }

  const downgradeModel = CHEAPEST_MODELS[adapterType];

  if (orgBudget.monthlyCents > 0 && orgPercent >= orgBudget.alertThreshold && downgradeModel) {
    return { action: "downgrade", reason: `Org budget at ${orgPercent}%`, downgradeModel };
  }

  if (agentBudget.monthlyCents > 0 && agentPercent >= agentBudget.alertThreshold && downgradeModel) {
    return { action: "downgrade", reason: `Agent budget at ${agentPercent}%`, downgradeModel };
  }

  return { action: "allow", reason: "Within budget" };
}

export async function getAgentCostHistory(agentId: string, period?: string) {
  const db = getDatabase();
  const conditions = [eq(agentCosts.agentId, agentId)];

  if (period) {
    conditions.push(
      sql`to_char(${agentCosts.createdAt}, 'YYYY-MM') = ${period}`,
    );
  }

  const rows = await db
    .select()
    .from(agentCosts)
    .where(and(...conditions))
    .orderBy(agentCosts.createdAt);

  return rows;
}

export async function getOrganisationCosts(orgId: string) {
  const db = getDatabase();
  const period = currentPeriod();

  const rows = await db
    .select({
      agentId: agents.id,
      agentName: agents.name,
      budgetMonthlyCents: agents.budgetMonthlyCents,
      spentMonthlyCents: agents.spentMonthlyCents,
      status: agents.status,
      pauseReason: agents.pauseReason,
    })
    .from(agents)
    .where(eq(agents.organisationId, orgId))
    .orderBy(agents.name);

  const orgBudget = await getOrCreateOrgBudget(orgId);
  const totalBudget = rows.reduce((s, r) => s + r.budgetMonthlyCents, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spentMonthlyCents, 0);

  return {
    period,
    orgBudget: {
      monthlyCents: orgBudget.monthlyCents,
      spentCents: orgBudget.spentCents,
      alertThreshold: orgBudget.alertThreshold,
      pauseThreshold: orgBudget.pauseThreshold,
      percentUsed: orgBudget.monthlyCents > 0
        ? Math.round((orgBudget.spentCents / orgBudget.monthlyCents) * 100)
        : 0,
    },
    totalBudgetCents: totalBudget,
    totalSpentCents: totalSpent,
    agents: rows.map((r) => ({
      agentId: r.agentId,
      name: r.agentName,
      budgetCents: r.budgetMonthlyCents,
      spentCents: r.spentMonthlyCents,
      percentUsed: r.budgetMonthlyCents > 0
        ? Math.round((r.spentMonthlyCents / r.budgetMonthlyCents) * 100)
        : 0,
      status: r.status,
      pauseReason: r.pauseReason,
    })),
  };
}

export async function resetMonthlyBudgets() {
  const db = getDatabase();
  const period = currentPeriod();

  const allAgents = await db
    .select({ id: agents.id, budgetMonthlyCents: agents.budgetMonthlyCents })
    .from(agents);

  for (const agent of allAgents) {
    const [existing] = await db
      .select({ id: agentBudgets.id })
      .from(agentBudgets)
      .where(and(eq(agentBudgets.agentId, agent.id), eq(agentBudgets.period, period)))
      .limit(1);

    if (!existing) {
      await db.insert(agentBudgets).values({
        agentId: agent.id,
        monthlyCents: agent.budgetMonthlyCents,
        spentCents: 0,
        alertThreshold: 80,
        pauseThreshold: 100,
        period,
      });
    }

    await db
      .update(agents)
      .set({
        spentMonthlyCents: 0,
        pauseReason: null,
        pausedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(agents.id, agent.id));
  }

  return { period, agentsReset: allAgents.length };
}
