import { eq, and, sql, gte, lte, count, sum } from "drizzle-orm";
import {
  getDatabase,
  missions,
  pulses,
  agentCosts,
} from "@orchestrix/db";

interface DateRangeFilter {
  startDate?: string;
  endDate?: string;
  agentId?: string;
  projectId?: string;
  goalId?: string;
}

interface PaginationOpts {
  page: number;
  limit: number;
}

function buildDateConditions(
  table: { createdAt: any },
  filters: DateRangeFilter,
) {
  const conditions = [];
  if (filters.startDate) {
    conditions.push(gte(table.createdAt, new Date(filters.startDate)));
  }
  if (filters.endDate) {
    conditions.push(lte(table.createdAt, new Date(filters.endDate)));
  }
  return conditions;
}

export async function getVelocity(
  orgId: string,
  filters: DateRangeFilter,
  pagination: PaginationOpts,
) {
  const db = getDatabase();
  const conditions = [
    eq(missions.organisationId, orgId),
    eq(missions.status, "done"),
    ...buildDateConditions(missions, filters),
  ];

  if (filters.agentId) {
    conditions.push(eq(missions.assigneeAgentId, filters.agentId));
  }
  if (filters.projectId) {
    conditions.push(eq(missions.projectId, filters.projectId));
  }
  if (filters.goalId) {
    conditions.push(eq(missions.objectifId, filters.goalId));
  }

  const where = and(...conditions);

  const weeklyVelocity = await db
    .select({
      week: sql<string>`to_char(date_trunc('week', ${missions.completedAt}), 'IYYY-IW')`.as("week"),
      completed: count().as("completed"),
      avgCycleTimeHours: sql<number>`round(avg(extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600)::numeric, 1)`.as("avg_cycle_time_hours"),
    })
    .from(missions)
    .where(where)
    .groupBy(sql`date_trunc('week', ${missions.completedAt})`)
    .orderBy(sql`date_trunc('week', ${missions.completedAt}) desc`)
    .limit(pagination.limit)
    .offset((pagination.page - 1) * pagination.limit);

  const [totalResult] = await db
    .select({
      total: count(),
      avgCompleted: sql<number>`round(avg(weekly.completed)::numeric, 1)`,
    })
    .from(
      db
        .select({
          completed: count().as("completed"),
        })
        .from(missions)
        .where(where)
        .groupBy(sql`date_trunc('week', ${missions.completedAt})`)
        .as("weekly"),
    );

  return {
    data: weeklyVelocity,
    summary: {
      avgWeeklyVelocity: totalResult?.avgCompleted ?? 0,
      totalWeeks: totalResult?.total ?? 0,
    },
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}

export async function getThroughput(
  orgId: string,
  filters: DateRangeFilter & { period?: "day" | "week" | "month" },
  pagination: PaginationOpts,
) {
  const db = getDatabase();
  const period = filters.period ?? "week";
  const truncExpr = sql`date_trunc(${period}, ${missions.completedAt})`;

  const dateFormat =
    period === "day"
      ? "YYYY-MM-DD"
      : period === "week"
        ? "IYYY-IW"
        : "YYYY-MM";

  const conditions = [
    eq(missions.organisationId, orgId),
    eq(missions.status, "done"),
    ...buildDateConditions(missions, filters),
  ];

  if (filters.agentId) {
    conditions.push(eq(missions.assigneeAgentId, filters.agentId));
  }
  if (filters.projectId) {
    conditions.push(eq(missions.projectId, filters.projectId));
  }
  if (filters.goalId) {
    conditions.push(eq(missions.objectifId, filters.goalId));
  }

  const where = and(...conditions);

  const throughputData = await db
    .select({
      period: sql<string>`to_char(${truncExpr}, ${dateFormat})`.as("period"),
      completed: count().as("completed"),
      byPriority: sql<Record<string, number>>`jsonb_object_agg(
        coalesce(${missions.priority}, 'unknown'),
        1
      )`.as("by_priority"),
    })
    .from(missions)
    .where(where)
    .groupBy(truncExpr)
    .orderBy(sql`${truncExpr} desc`)
    .limit(pagination.limit)
    .offset((pagination.page - 1) * pagination.limit);

  const priorityBreakdown = await db
    .select({
      period: sql<string>`to_char(${truncExpr}, ${dateFormat})`.as("period"),
      priority: missions.priority,
      count: count(),
    })
    .from(missions)
    .where(where)
    .groupBy(truncExpr, missions.priority)
    .orderBy(sql`${truncExpr} desc`);

  const periodMap = new Map<string, Record<string, number>>();
  for (const row of priorityBreakdown) {
    if (!periodMap.has(row.period)) {
      periodMap.set(row.period, {});
    }
    periodMap.get(row.period)![row.priority] = row.count;
  }

  const [totalResult] = await db
    .select({ total: count() })
    .from(missions)
    .where(where);

  return {
    data: throughputData.map((row) => ({
      period: row.period,
      completed: row.completed,
      byPriority: periodMap.get(row.period) ?? {},
    })),
    summary: {
      totalCompleted: totalResult?.total ?? 0,
    },
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}

export async function getAvgTime(
  orgId: string,
  filters: DateRangeFilter & { groupBy?: "priority" | "project" | "agent" },
  pagination: PaginationOpts,
) {
  const db = getDatabase();
  const groupByField = filters.groupBy ?? "priority";

  const conditions = [
    eq(missions.organisationId, orgId),
    eq(missions.status, "done"),
    sql`${missions.startedAt} is not null`,
    sql`${missions.completedAt} is not null`,
    ...buildDateConditions(missions, filters),
  ];

  if (filters.agentId) {
    conditions.push(eq(missions.assigneeAgentId, filters.agentId));
  }
  if (filters.projectId) {
    conditions.push(eq(missions.projectId, filters.projectId));
  }
  if (filters.goalId) {
    conditions.push(eq(missions.objectifId, filters.goalId));
  }

  const where = and(...conditions);

  const groupCol =
    groupByField === "priority"
      ? missions.priority
      : groupByField === "project"
        ? missions.projectId
        : missions.assigneeAgentId;

  const rows = await db
    .select({
      group: groupCol,
      count: count(),
      avgHours: sql<number>`round(avg(extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600)::numeric, 1)`,
      minHours: sql<number>`round(min(extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600)::numeric, 1)`,
      maxHours: sql<number>`round(max(extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600)::numeric, 1)`,
      medianHours: sql<number>`round(percentile_cont(0.5) within group (order by extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600)::numeric, 1)`,
    })
    .from(missions)
    .where(where)
    .groupBy(groupCol)
    .orderBy(sql`avg(extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600) asc`)
    .limit(pagination.limit)
    .offset((pagination.page - 1) * pagination.limit);

  const [overall] = await db
    .select({
      totalMissions: count(),
      avgHours: sql<number>`round(avg(extract(epoch from (${missions.completedAt} - ${missions.startedAt})) / 3600)::numeric, 1)`,
    })
    .from(missions)
    .where(where);

  return {
    data: rows.map((r) => ({
      group: r.group,
      groupBy: groupByField,
      count: r.count,
      avgHours: r.avgHours,
      minHours: r.minHours,
      maxHours: r.maxHours,
      medianHours: r.medianHours,
    })),
    summary: {
      totalMissions: overall?.totalMissions ?? 0,
      overallAvgHours: overall?.avgHours ?? 0,
    },
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}

export async function getCostAnalytics(
  orgId: string,
  filters: DateRangeFilter & { groupBy?: "goal" | "project" | "agent" },
  pagination: PaginationOpts,
) {
  const db = getDatabase();
  const groupByField = filters.groupBy ?? "project";

  const baseConditions = [eq(pulses.organisationId, orgId)];

  if (filters.startDate) {
    baseConditions.push(gte(agentCosts.createdAt, new Date(filters.startDate)));
  }
  if (filters.endDate) {
    baseConditions.push(lte(agentCosts.createdAt, new Date(filters.endDate)));
  }
  if (filters.agentId) {
    baseConditions.push(eq(agentCosts.agentId, filters.agentId));
  }

  const missionJoinConditions = [];
  if (filters.projectId) {
    missionJoinConditions.push(eq(missions.projectId, filters.projectId));
  }
  if (filters.goalId) {
    missionJoinConditions.push(eq(missions.objectifId, filters.goalId));
  }

  const groupCol =
    groupByField === "goal"
      ? missions.objectifId
      : groupByField === "project"
        ? missions.projectId
        : agentCosts.agentId;

  const allConditions = [...baseConditions, ...missionJoinConditions];
  const where = and(...allConditions);

  const rows = await db
    .select({
      group: groupCol,
      totalCostCents: sum(agentCosts.costCents).mapWith(Number),
      totalTokensIn: sum(agentCosts.tokensIn).mapWith(Number),
      totalTokensOut: sum(agentCosts.tokensOut).mapWith(Number),
      pulseCount: count(),
    })
    .from(agentCosts)
    .innerJoin(pulses, eq(agentCosts.pulseId, pulses.id))
    .leftJoin(missions, eq(pulses.missionId, missions.id))
    .where(where)
    .groupBy(groupCol)
    .orderBy(sql`sum(${agentCosts.costCents}) desc`)
    .limit(pagination.limit)
    .offset((pagination.page - 1) * pagination.limit);

  const [totals] = await db
    .select({
      totalCostCents: sum(agentCosts.costCents).mapWith(Number),
      totalTokensIn: sum(agentCosts.tokensIn).mapWith(Number),
      totalTokensOut: sum(agentCosts.tokensOut).mapWith(Number),
      totalPulses: count(),
    })
    .from(agentCosts)
    .innerJoin(pulses, eq(agentCosts.pulseId, pulses.id))
    .leftJoin(missions, eq(pulses.missionId, missions.id))
    .where(where);

  return {
    data: rows.map((r) => ({
      group: r.group,
      groupBy: groupByField,
      totalCostCents: r.totalCostCents ?? 0,
      totalTokensIn: r.totalTokensIn ?? 0,
      totalTokensOut: r.totalTokensOut ?? 0,
      pulseCount: r.pulseCount,
    })),
    summary: {
      totalCostCents: totals?.totalCostCents ?? 0,
      totalTokensIn: totals?.totalTokensIn ?? 0,
      totalTokensOut: totals?.totalTokensOut ?? 0,
      totalPulses: totals?.totalPulses ?? 0,
    },
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}
