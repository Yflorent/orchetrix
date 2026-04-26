import { eq, and, gte, desc, isNull, sql, type SQL } from "drizzle-orm";
import {
  getDatabase,
  alertRules,
  alertHistory,
  agents,
  missions,
  agentBudgets,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";
import { emitEvent } from "./notifications.js";

// ── Rule CRUD ──────────────────────────────────────────────

export interface CreateRuleInput {
  organisationId: string;
  name: string;
  description?: string;
  ruleType: string;
  severity?: string;
  enabled?: boolean;
  config: Record<string, unknown>;
  cooldownMinutes?: number;
}

export async function createRule(input: CreateRuleInput) {
  const db = getDatabase();
  const [row] = await db
    .insert(alertRules)
    .values({
      organisationId: input.organisationId,
      name: input.name,
      description: input.description ?? null,
      ruleType: input.ruleType,
      severity: input.severity ?? "warning",
      enabled: input.enabled ?? true,
      config: input.config,
      cooldownMinutes: input.cooldownMinutes ?? 60,
    })
    .returning();
  return row!;
}

export async function updateRule(
  ruleId: string,
  orgId: string,
  updates: Partial<Omit<CreateRuleInput, "organisationId">>,
) {
  const db = getDatabase();

  const [existing] = await db
    .select()
    .from(alertRules)
    .where(and(eq(alertRules.id, ruleId), eq(alertRules.organisationId, orgId)))
    .limit(1);

  if (!existing) throw ApiError.notFound("NOT_FOUND", "Alert rule not found");

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.description !== undefined) patch.description = updates.description;
  if (updates.ruleType !== undefined) patch.ruleType = updates.ruleType;
  if (updates.severity !== undefined) patch.severity = updates.severity;
  if (updates.enabled !== undefined) patch.enabled = updates.enabled;
  if (updates.config !== undefined) patch.config = updates.config;
  if (updates.cooldownMinutes !== undefined) patch.cooldownMinutes = updates.cooldownMinutes;

  const [updated] = await db
    .update(alertRules)
    .set(patch)
    .where(eq(alertRules.id, ruleId))
    .returning();
  return updated!;
}

export async function deleteRule(ruleId: string, orgId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: alertRules.id })
    .from(alertRules)
    .where(and(eq(alertRules.id, ruleId), eq(alertRules.organisationId, orgId)))
    .limit(1);

  if (!existing) throw ApiError.notFound("NOT_FOUND", "Alert rule not found");

  await db.delete(alertRules).where(eq(alertRules.id, ruleId));
}

export async function listRules(orgId: string, ruleType?: string) {
  const db = getDatabase();
  const conditions: SQL[] = [eq(alertRules.organisationId, orgId)];
  if (ruleType) conditions.push(eq(alertRules.ruleType, ruleType));

  return db
    .select()
    .from(alertRules)
    .where(and(...conditions))
    .orderBy(alertRules.name);
}

export async function getRule(ruleId: string, orgId: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(alertRules)
    .where(and(eq(alertRules.id, ruleId), eq(alertRules.organisationId, orgId)))
    .limit(1);
  if (!row) throw ApiError.notFound("NOT_FOUND", "Alert rule not found");
  return row;
}

// ── Alert History ──────────────────────────────────────────

export interface AlertHistoryFilters {
  organisationId: string;
  ruleId?: string;
  ruleType?: string;
  severity?: string;
  acknowledged?: boolean;
  resolved?: boolean;
  page?: number;
  limit?: number;
}

export async function listAlertHistory(filters: AlertHistoryFilters) {
  const db = getDatabase();
  const page = filters.page ?? 1;
  const limit = Math.min(filters.limit ?? 50, 200);
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [eq(alertHistory.organisationId, filters.organisationId)];
  if (filters.ruleId) conditions.push(eq(alertHistory.ruleId, filters.ruleId));
  if (filters.ruleType) conditions.push(eq(alertHistory.ruleType, filters.ruleType));
  if (filters.severity) conditions.push(eq(alertHistory.severity, filters.severity));
  if (filters.acknowledged === true) conditions.push(sql`${alertHistory.acknowledgedAt} IS NOT NULL`);
  if (filters.acknowledged === false) conditions.push(isNull(alertHistory.acknowledgedAt));
  if (filters.resolved === true) conditions.push(sql`${alertHistory.resolvedAt} IS NOT NULL`);
  if (filters.resolved === false) conditions.push(isNull(alertHistory.resolvedAt));

  const data = await db
    .select()
    .from(alertHistory)
    .where(and(...conditions))
    .orderBy(desc(alertHistory.createdAt))
    .limit(limit)
    .offset(offset);

  return { data, pagination: { page, limit } };
}

export async function acknowledgeAlert(alertId: string, orgId: string, userId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(alertHistory)
    .where(and(eq(alertHistory.id, alertId), eq(alertHistory.organisationId, orgId)))
    .limit(1);

  if (!existing) throw ApiError.notFound("NOT_FOUND", "Alert not found");

  const [updated] = await db
    .update(alertHistory)
    .set({ acknowledgedAt: new Date(), acknowledgedBy: userId })
    .where(eq(alertHistory.id, alertId))
    .returning();
  return updated!;
}

export async function resolveAlert(alertId: string, orgId: string) {
  const db = getDatabase();
  const [existing] = await db
    .select()
    .from(alertHistory)
    .where(and(eq(alertHistory.id, alertId), eq(alertHistory.organisationId, orgId)))
    .limit(1);

  if (!existing) throw ApiError.notFound("NOT_FOUND", "Alert not found");

  const [updated] = await db
    .update(alertHistory)
    .set({ resolvedAt: new Date() })
    .where(eq(alertHistory.id, alertId))
    .returning();
  return updated!;
}

// ── Rule Evaluation Engine ─────────────────────────────────

interface FiredAlert {
  ruleId: string;
  ruleType: string;
  severity: string;
  title: string;
  message: string;
  data: Record<string, unknown>;
}

async function isInCooldown(ruleId: string, cooldownMinutes: number): Promise<boolean> {
  const db = getDatabase();
  const cutoff = new Date(Date.now() - cooldownMinutes * 60_000);
  const [recent] = await db
    .select({ id: alertHistory.id })
    .from(alertHistory)
    .where(and(eq(alertHistory.ruleId, ruleId), gte(alertHistory.createdAt, cutoff)))
    .limit(1);
  return !!recent;
}

async function evaluateUnderperformance(
  orgId: string,
  rule: typeof alertRules.$inferSelect,
): Promise<FiredAlert | null> {
  const db = getDatabase();
  const cfg = rule.config as { velocityThreshold?: number; periodDays?: number };
  const threshold = cfg.velocityThreshold ?? 3;
  const periodDays = cfg.periodDays ?? 7;
  const since = new Date(Date.now() - periodDays * 86_400_000);

  const [result] = await db
    .select({ completed: sql<number>`count(*)`.as("completed") })
    .from(missions)
    .where(
      and(
        eq(missions.organisationId, orgId),
        eq(missions.status, "done"),
        gte(missions.completedAt, since),
      ),
    );

  const completed = result?.completed ?? 0;

  if (completed < threshold) {
    return {
      ruleId: rule.id,
      ruleType: rule.ruleType,
      severity: rule.severity,
      title: `Sous-performance detectee`,
      message: `Seulement ${completed} mission(s) completee(s) sur les ${periodDays} derniers jours (seuil: ${threshold}).`,
      data: { completed, threshold, periodDays },
    };
  }
  return null;
}

async function evaluateBudgetCritical(
  orgId: string,
  rule: typeof alertRules.$inferSelect,
): Promise<FiredAlert[]> {
  const db = getDatabase();
  const cfg = rule.config as { percentThreshold?: number };
  const percentThreshold = cfg.percentThreshold ?? 80;

  const now = new Date();
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const budgets = await db
    .select({
      agentId: agentBudgets.agentId,
      agentName: agents.name,
      monthlyCents: agentBudgets.monthlyCents,
      spentCents: agentBudgets.spentCents,
    })
    .from(agentBudgets)
    .innerJoin(agents, eq(agents.id, agentBudgets.agentId))
    .where(
      and(
        eq(agents.organisationId, orgId),
        eq(agentBudgets.period, period),
      ),
    );

  const alerts: FiredAlert[] = [];

  for (const b of budgets) {
    if (b.monthlyCents <= 0) continue;
    const pct = Math.round((b.spentCents / b.monthlyCents) * 100);
    if (pct >= percentThreshold) {
      alerts.push({
        ruleId: rule.id,
        ruleType: rule.ruleType,
        severity: pct >= 100 ? "critical" : rule.severity,
        title: `Budget critique: ${b.agentName}`,
        message: `Agent "${b.agentName}" a utilise ${pct}% de son budget mensuel (${b.spentCents}/${b.monthlyCents} centimes).`,
        data: { agentId: b.agentId, agentName: b.agentName, percentUsed: pct, spentCents: b.spentCents, monthlyCents: b.monthlyCents },
      });
    }
  }

  return alerts;
}

async function evaluateMissionBlocked(
  orgId: string,
  rule: typeof alertRules.$inferSelect,
): Promise<FiredAlert[]> {
  const db = getDatabase();
  const cfg = rule.config as { blockedHours?: number };
  const blockedHours = cfg.blockedHours ?? 24;
  const cutoff = new Date(Date.now() - blockedHours * 3_600_000);

  const blocked = await db
    .select({
      id: missions.id,
      identifier: missions.identifier,
      title: missions.title,
      updatedAt: missions.updatedAt,
    })
    .from(missions)
    .where(
      and(
        eq(missions.organisationId, orgId),
        eq(missions.status, "blocked"),
        sql`${missions.updatedAt} <= ${cutoff}`,
      ),
    );

  return blocked.map((m) => ({
    ruleId: rule.id,
    ruleType: rule.ruleType,
    severity: rule.severity,
    title: `Mission bloquee: ${m.identifier}`,
    message: `"${m.title}" est bloquee depuis plus de ${blockedHours}h.`,
    data: { missionId: m.id, identifier: m.identifier, title: m.title },
  }));
}

async function evaluateAgentIdle(
  orgId: string,
  rule: typeof alertRules.$inferSelect,
): Promise<FiredAlert[]> {
  const db = getDatabase();
  const cfg = rule.config as { idleHours?: number };
  const idleHours = cfg.idleHours ?? 24;
  const cutoff = new Date(Date.now() - idleHours * 3_600_000);

  const idleAgents = await db
    .select({
      id: agents.id,
      name: agents.name,
      lastPulseAt: agents.lastPulseAt,
    })
    .from(agents)
    .where(
      and(
        eq(agents.organisationId, orgId),
        sql`${agents.status} NOT IN ('paused', 'archived')`,
        sql`(${agents.lastPulseAt} IS NULL OR ${agents.lastPulseAt} <= ${cutoff})`,
      ),
    );

  return idleAgents.map((a) => ({
    ruleId: rule.id,
    ruleType: rule.ruleType,
    severity: rule.severity,
    title: `Agent inactif: ${a.name}`,
    message: `Agent "${a.name}" n'a pas eu d'activite depuis plus de ${idleHours}h.`,
    data: { agentId: a.id, agentName: a.name, lastPulseAt: a.lastPulseAt?.toISOString() ?? null },
  }));
}

export async function evaluateRules(orgId: string) {
  const db = getDatabase();

  const rules = await db
    .select()
    .from(alertRules)
    .where(and(eq(alertRules.organisationId, orgId), eq(alertRules.enabled, true)));

  const fired: Array<typeof alertHistory.$inferSelect> = [];

  for (const rule of rules) {
    if (await isInCooldown(rule.id, rule.cooldownMinutes)) continue;

    let candidates: FiredAlert[] = [];

    switch (rule.ruleType) {
      case "underperformance": {
        const r = await evaluateUnderperformance(orgId, rule);
        if (r) candidates.push(r);
        break;
      }
      case "budget_critical":
        candidates = await evaluateBudgetCritical(orgId, rule);
        break;
      case "mission_blocked":
        candidates = await evaluateMissionBlocked(orgId, rule);
        break;
      case "agent_idle":
        candidates = await evaluateAgentIdle(orgId, rule);
        break;
    }

    for (const alert of candidates) {
      const [row] = await db
        .insert(alertHistory)
        .values({
          organisationId: orgId,
          ruleId: alert.ruleId,
          ruleType: alert.ruleType,
          severity: alert.severity,
          title: alert.title,
          message: alert.message,
          data: alert.data,
        })
        .returning();

      await emitEvent({
        organisationId: orgId,
        eventType: `alert_${alert.ruleType}`,
        severity: alert.severity,
        source: "alerting",
        title: alert.title,
        body: alert.message,
        payload: alert.data,
      });

      fired.push(row!);
    }
  }

  return { evaluated: rules.length, fired };
}
