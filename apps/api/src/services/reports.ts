import { eq, and, gte, lte, sql, type SQL } from "drizzle-orm";
import {
  getDatabase,
  agents,
  missions,
  agentCosts,
  pulses,
  pulseMetrics,
} from "@orchestrix/db";
import PDFDocument from "pdfkit";
import { stringify } from "csv-stringify/sync";
import { Readable } from "node:stream";

export type ReportType = "executive_summary" | "project_detail" | "agent_performance";
export type ReportFormat = "pdf" | "csv";

export interface ReportFilters {
  organisationId: string;
  type: ReportType;
  format: ReportFormat;
  from?: Date;
  to?: Date;
  projectId?: string;
  agentId?: string;
  metrics?: string[];
}

interface AgentSummary {
  agentId: string;
  name: string;
  status: string;
  budgetCents: number;
  spentCents: number;
  percentUsed: number;
  totalPulses: number;
  successfulPulses: number;
  failedPulses: number;
  avgLatencyMs: number;
  totalTokensIn: number;
  totalTokensOut: number;
}

interface MissionSummary {
  total: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  avgCompletionDays: number | null;
}

interface ProjectSummary {
  projectId: string | null;
  projectName: string;
  missions: MissionSummary;
  totalCostCents: number;
}

export interface ReportData {
  generatedAt: string;
  period: { from: string; to: string };
  type: ReportType;
  organisationId: string;
  agentSummaries: AgentSummary[];
  missionSummary: MissionSummary;
  projectSummaries: ProjectSummary[];
  totalCostCents: number;
  totalBudgetCents: number;
}

export async function gatherReportData(filters: ReportFilters): Promise<ReportData> {
  const db = getDatabase();
  const now = new Date();
  const from = filters.from ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const to = filters.to ?? now;

  const orgAgents = await db
    .select({
      id: agents.id,
      name: agents.name,
      status: agents.status,
      budgetMonthlyCents: agents.budgetMonthlyCents,
      spentMonthlyCents: agents.spentMonthlyCents,
    })
    .from(agents)
    .where(
      filters.agentId
        ? and(eq(agents.organisationId, filters.organisationId), eq(agents.id, filters.agentId))
        : eq(agents.organisationId, filters.organisationId),
    )
    .orderBy(agents.name);

  const agentSummaries: AgentSummary[] = [];
  for (const agent of orgAgents) {
    const pulseConditions: SQL[] = [
      eq(pulses.agentId, agent.id),
      gte(pulses.createdAt, from),
      lte(pulses.createdAt, to),
    ];
    const [pulseStats] = await db
      .select({
        total: sql<number>`count(*)::int`,
        successful: sql<number>`count(*) filter (where ${pulses.status} = 'completed')::int`,
        failed: sql<number>`count(*) filter (where ${pulses.status} = 'failed')::int`,
      })
      .from(pulses)
      .where(and(...pulseConditions));

    const [metricStats] = await db
      .select({
        avgLatency: sql<number>`coalesce(avg(${pulseMetrics.latencyMs}), 0)::int`,
        totalIn: sql<number>`coalesce(sum(${pulseMetrics.tokensIn}), 0)::int`,
        totalOut: sql<number>`coalesce(sum(${pulseMetrics.tokensOut}), 0)::int`,
      })
      .from(pulseMetrics)
      .where(
        and(
          eq(pulseMetrics.agentId, agent.id),
          gte(pulseMetrics.createdAt, from),
          lte(pulseMetrics.createdAt, to),
        ),
      );

    agentSummaries.push({
      agentId: agent.id,
      name: agent.name,
      status: agent.status,
      budgetCents: agent.budgetMonthlyCents,
      spentCents: agent.spentMonthlyCents,
      percentUsed:
        agent.budgetMonthlyCents > 0
          ? Math.round((agent.spentMonthlyCents / agent.budgetMonthlyCents) * 100)
          : 0,
      totalPulses: pulseStats?.total ?? 0,
      successfulPulses: pulseStats?.successful ?? 0,
      failedPulses: pulseStats?.failed ?? 0,
      avgLatencyMs: metricStats?.avgLatency ?? 0,
      totalTokensIn: metricStats?.totalIn ?? 0,
      totalTokensOut: metricStats?.totalOut ?? 0,
    });
  }

  const missionConditions: SQL[] = [
    eq(missions.organisationId, filters.organisationId),
    gte(missions.createdAt, from),
    lte(missions.createdAt, to),
  ];
  if (filters.projectId) {
    missionConditions.push(eq(missions.projectId, filters.projectId));
  }

  const missionRows = await db
    .select({
      status: missions.status,
      priority: missions.priority,
      projectId: missions.projectId,
      startedAt: missions.startedAt,
      completedAt: missions.completedAt,
    })
    .from(missions)
    .where(and(...missionConditions));

  const byStatus: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  let completionDaysSum = 0;
  let completionCount = 0;

  for (const m of missionRows) {
    byStatus[m.status] = (byStatus[m.status] ?? 0) + 1;
    byPriority[m.priority] = (byPriority[m.priority] ?? 0) + 1;
    if (m.completedAt && m.startedAt) {
      completionDaysSum +=
        (m.completedAt.getTime() - m.startedAt.getTime()) / (1000 * 60 * 60 * 24);
      completionCount++;
    }
  }

  const missionSummary: MissionSummary = {
    total: missionRows.length,
    byStatus,
    byPriority,
    avgCompletionDays: completionCount > 0 ? Math.round(completionDaysSum / completionCount * 10) / 10 : null,
  };

  const projectMap = new Map<string | null, { missions: typeof missionRows; costCents: number }>();
  for (const m of missionRows) {
    const key = m.projectId;
    if (!projectMap.has(key)) projectMap.set(key, { missions: [], costCents: 0 });
    projectMap.get(key)!.missions.push(m);
  }

  const [costAgg] = await db
    .select({ total: sql<number>`coalesce(sum(${agentCosts.costCents}), 0)::int` })
    .from(agentCosts)
    .innerJoin(agents, eq(agentCosts.agentId, agents.id))
    .where(
      and(
        eq(agents.organisationId, filters.organisationId),
        gte(agentCosts.createdAt, from),
        lte(agentCosts.createdAt, to),
      ),
    );

  const projectSummaries: ProjectSummary[] = [];
  for (const [projId, data] of projectMap) {
    const pByStatus: Record<string, number> = {};
    const pByPriority: Record<string, number> = {};
    let pCompDays = 0;
    let pCompCount = 0;
    for (const m of data.missions) {
      pByStatus[m.status] = (pByStatus[m.status] ?? 0) + 1;
      pByPriority[m.priority] = (pByPriority[m.priority] ?? 0) + 1;
      if (m.completedAt && m.startedAt) {
        pCompDays += (m.completedAt.getTime() - m.startedAt.getTime()) / (1000 * 60 * 60 * 24);
        pCompCount++;
      }
    }
    projectSummaries.push({
      projectId: projId,
      projectName: projId ?? "Unassigned",
      missions: {
        total: data.missions.length,
        byStatus: pByStatus,
        byPriority: pByPriority,
        avgCompletionDays: pCompCount > 0 ? Math.round(pCompDays / pCompCount * 10) / 10 : null,
      },
      totalCostCents: data.costCents,
    });
  }

  const totalBudget = agentSummaries.reduce((s, a) => s + a.budgetCents, 0);

  return {
    generatedAt: now.toISOString(),
    period: { from: from.toISOString(), to: to.toISOString() },
    type: filters.type,
    organisationId: filters.organisationId,
    agentSummaries,
    missionSummary,
    projectSummaries,
    totalCostCents: costAgg?.total ?? 0,
    totalBudgetCents: totalBudget,
  };
}

export function generateCsv(data: ReportData): string {
  const rows: Record<string, string | number>[] = [];

  if (data.type === "agent_performance") {
    for (const a of data.agentSummaries) {
      rows.push({
        agent_name: a.name,
        status: a.status,
        budget_cents: a.budgetCents,
        spent_cents: a.spentCents,
        percent_used: a.percentUsed,
        total_pulses: a.totalPulses,
        successful_pulses: a.successfulPulses,
        failed_pulses: a.failedPulses,
        avg_latency_ms: a.avgLatencyMs,
        tokens_in: a.totalTokensIn,
        tokens_out: a.totalTokensOut,
      });
    }
  } else if (data.type === "project_detail") {
    for (const p of data.projectSummaries) {
      rows.push({
        project_id: p.projectId ?? "",
        project_name: p.projectName,
        total_missions: p.missions.total,
        done: p.missions.byStatus["done"] ?? 0,
        in_progress: p.missions.byStatus["in_progress"] ?? 0,
        blocked: p.missions.byStatus["blocked"] ?? 0,
        backlog: p.missions.byStatus["backlog"] ?? 0,
        avg_completion_days: p.missions.avgCompletionDays ?? "",
        cost_cents: p.totalCostCents,
      });
    }
  } else {
    rows.push({
      period_from: data.period.from,
      period_to: data.period.to,
      total_agents: data.agentSummaries.length,
      total_missions: data.missionSummary.total,
      missions_done: data.missionSummary.byStatus["done"] ?? 0,
      missions_in_progress: data.missionSummary.byStatus["in_progress"] ?? 0,
      missions_blocked: data.missionSummary.byStatus["blocked"] ?? 0,
      total_budget_cents: data.totalBudgetCents,
      total_cost_cents: data.totalCostCents,
      avg_completion_days: data.missionSummary.avgCompletionDays ?? "",
    });
    for (const a of data.agentSummaries) {
      rows.push({
        period_from: "",
        period_to: "",
        total_agents: "",
        total_missions: "",
        missions_done: "",
        missions_in_progress: "",
        missions_blocked: "",
        total_budget_cents: "",
        total_cost_cents: "",
        avg_completion_days: "",
        agent_name: a.name,
        agent_budget_cents: a.budgetCents,
        agent_spent_cents: a.spentCents,
        agent_pulses: a.totalPulses,
      });
    }
  }

  if (rows.length === 0) {
    return "No data available for the selected filters.\n";
  }

  return stringify(rows, { header: true });
}

export function generatePdfStream(data: ReportData): Readable {
  const doc = new PDFDocument({ size: "A4", margin: 50 });

  const titleMap: Record<ReportType, string> = {
    executive_summary: "Executive Summary Report",
    project_detail: "Project Detail Report",
    agent_performance: "Agent Performance Report",
  };

  doc.fontSize(20).text(titleMap[data.type], { align: "center" });
  doc.moveDown(0.5);
  doc
    .fontSize(10)
    .fillColor("#666")
    .text(
      `Period: ${new Date(data.period.from).toLocaleDateString()} — ${new Date(data.period.to).toLocaleDateString()}`,
      { align: "center" },
    );
  doc.text(`Generated: ${new Date(data.generatedAt).toLocaleString()}`, { align: "center" });
  doc.moveDown(1);

  doc.fillColor("#000");

  if (data.type === "executive_summary" || data.type === "project_detail") {
    doc.fontSize(14).text("Overview");
    doc.moveDown(0.3);
    doc.fontSize(10);
    doc.text(`Total Missions: ${data.missionSummary.total}`);
    doc.text(
      `Status Breakdown: ${Object.entries(data.missionSummary.byStatus)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ")}`,
    );
    doc.text(
      `Priority Breakdown: ${Object.entries(data.missionSummary.byPriority)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ")}`,
    );
    if (data.missionSummary.avgCompletionDays !== null) {
      doc.text(`Avg Completion Time: ${data.missionSummary.avgCompletionDays} days`);
    }
    doc.text(`Total Budget: $${(data.totalBudgetCents / 100).toFixed(2)}`);
    doc.text(`Total Spent: $${(data.totalCostCents / 100).toFixed(2)}`);
    doc.moveDown(1);
  }

  if (data.type === "project_detail" && data.projectSummaries.length > 0) {
    doc.fontSize(14).text("Projects");
    doc.moveDown(0.3);
    for (const p of data.projectSummaries) {
      doc.fontSize(11).text(p.projectName);
      doc.fontSize(10);
      doc.text(`  Missions: ${p.missions.total}`);
      doc.text(
        `  Status: ${Object.entries(p.missions.byStatus)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")}`,
      );
      if (p.missions.avgCompletionDays !== null) {
        doc.text(`  Avg Completion: ${p.missions.avgCompletionDays} days`);
      }
      doc.moveDown(0.3);
    }
    doc.moveDown(0.5);
  }

  if (data.type === "agent_performance" || data.type === "executive_summary") {
    doc.fontSize(14).text("Agent Performance");
    doc.moveDown(0.3);

    const colWidths = [120, 50, 70, 70, 60, 60, 60];
    const headers = ["Agent", "Status", "Budget", "Spent", "Pulses", "Success", "Failed"];
    const startX = doc.x;
    let y = doc.y;

    doc.fontSize(9).font("Helvetica-Bold");
    headers.forEach((h, i) => {
      const x = startX + colWidths.slice(0, i).reduce((s, w) => s + w, 0);
      doc.text(h, x, y, { width: colWidths[i], align: "left" });
    });
    y += 15;
    doc.font("Helvetica");

    for (const a of data.agentSummaries) {
      if (y > 750) {
        doc.addPage();
        y = 50;
      }
      const vals = [
        a.name,
        a.status,
        `$${(a.budgetCents / 100).toFixed(2)}`,
        `$${(a.spentCents / 100).toFixed(2)}`,
        String(a.totalPulses),
        String(a.successfulPulses),
        String(a.failedPulses),
      ];
      vals.forEach((v, i) => {
        const x = startX + colWidths.slice(0, i).reduce((s, w) => s + w, 0);
        doc.text(v, x, y, { width: colWidths[i], align: "left" });
      });
      y += 14;
    }
  }

  doc.end();
  return doc as unknown as Readable;
}
