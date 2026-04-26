import { eq, and, sql, gte, lte, count, sum, isNotNull } from "drizzle-orm";
import {
  getDatabase,
  missions,
  pulses,
  agentCosts,
  agents,
  pulseMetrics,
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
  const dateFormat =
    period === "day"
      ? "YYYY-MM-DD"
      : period === "week"
        ? "IYYY-IW"
        : "YYYY-MM";

  const conditions = [
    eq(missions.organisationId, orgId),
    eq(missions.status, "done"),
    isNotNull(missions.completedAt),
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

  // Pre-bucket in a subquery to avoid PGlite's strict GROUP BY matcher when
  // the same date_trunc expression appears in SELECT + GROUP BY.
  const bucketedRows = await db
    .select({
      bucket: sql<Date>`date_trunc(${period}, ${missions.completedAt})`.as(
        "bucket",
      ),
      priority: sql<string>`coalesce(${missions.priority}, 'unknown')`.as(
        "priority",
      ),
    })
    .from(missions)
    .where(where);

  // Aggregate in memory — volumes are bounded by the same WHERE that filters
  // missions completed in a window, and the throughput widget samples at most
  // a few hundred rows per call.
  const periodMap = new Map<string, { completed: number; byPriority: Record<string, number> }>();
  for (const row of bucketedRows) {
    const bucketKey = row.bucket instanceof Date ? row.bucket.toISOString() : String(row.bucket);
    const formattedPeriod = formatBucket(new Date(bucketKey), dateFormat);
    const entry = periodMap.get(formattedPeriod) ?? { completed: 0, byPriority: {} };
    entry.completed += 1;
    entry.byPriority[row.priority] = (entry.byPriority[row.priority] ?? 0) + 1;
    periodMap.set(formattedPeriod, entry);
  }

  const allPeriods = Array.from(periodMap.entries())
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0));
  const paged = allPeriods.slice(
    (pagination.page - 1) * pagination.limit,
    pagination.page * pagination.limit,
  );

  return {
    data: paged.map(([periodKey, entry]) => ({
      period: periodKey,
      completed: entry.completed,
      byPriority: entry.byPriority,
    })),
    summary: {
      totalCompleted: bucketedRows.length,
    },
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}

function formatBucket(date: Date, dateFormat: "YYYY-MM-DD" | "IYYY-IW" | "YYYY-MM"): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  if (dateFormat === "YYYY-MM-DD") return `${y}-${m}-${d}`;
  if (dateFormat === "YYYY-MM") return `${y}-${m}`;
  // ISO week (IYYY-IW)
  const tmp = new Date(Date.UTC(y, date.getUTCMonth(), date.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((tmp.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${tmp.getUTCFullYear()}-${String(weekNo).padStart(2, "0")}`;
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

export async function getAgentActivity(
  orgId: string,
  filters: DateRangeFilter,
  pagination: PaginationOpts,
) {
  const db = getDatabase();

  const conditions = [
    eq(pulses.organisationId, orgId),
    ...buildDateConditions(pulses, filters),
  ];

  if (filters.agentId) {
    conditions.push(eq(pulses.agentId, filters.agentId));
  }

  const where = and(...conditions);

  const heatmapData = await db
    .select({
      agentId: pulses.agentId,
      agentName: agents.name,
      date: sql<string>`to_char(${pulses.createdAt}::date, 'YYYY-MM-DD')`.as("date"),
      hour: sql<number>`extract(hour from ${pulses.createdAt})::int`.as("hour"),
      pulseCount: count().as("pulse_count"),
      avgDurationMs: sql<number>`round(avg(${pulses.durationMs})::numeric, 0)`,
    })
    .from(pulses)
    .innerJoin(agents, eq(pulses.agentId, agents.id))
    .where(where)
    .groupBy(pulses.agentId, agents.name, sql`${pulses.createdAt}::date`, sql`extract(hour from ${pulses.createdAt})`)
    .orderBy(sql`${pulses.createdAt}::date desc`, sql`extract(hour from ${pulses.createdAt})`)
    .limit(pagination.limit)
    .offset((pagination.page - 1) * pagination.limit);

  const agentSummaries = await db
    .select({
      agentId: pulses.agentId,
      agentName: agents.name,
      totalPulses: count(),
      activeDays: sql<number>`count(distinct ${pulses.createdAt}::date)`,
      avgDailyPulses: sql<number>`round(count(*)::numeric / nullif(count(distinct ${pulses.createdAt}::date), 0), 1)`,
    })
    .from(pulses)
    .innerJoin(agents, eq(pulses.agentId, agents.id))
    .where(where)
    .groupBy(pulses.agentId, agents.name)
    .orderBy(sql`count(*) desc`);

  return {
    data: heatmapData.map((r) => ({
      agentId: r.agentId,
      agentName: r.agentName,
      date: r.date,
      hour: r.hour,
      pulseCount: r.pulseCount,
      avgDurationMs: r.avgDurationMs,
    })),
    agents: agentSummaries.map((a) => ({
      agentId: a.agentId,
      agentName: a.agentName,
      totalPulses: a.totalPulses,
      activeDays: a.activeDays,
      avgDailyPulses: a.avgDailyPulses,
    })),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}

export async function getMissionFlow(
  orgId: string,
  filters: DateRangeFilter,
) {
  const db = getDatabase();

  const conditions = [
    eq(missions.organisationId, orgId),
    ...buildDateConditions(missions, filters),
  ];

  if (filters.projectId) {
    conditions.push(eq(missions.projectId, filters.projectId));
  }
  if (filters.goalId) {
    conditions.push(eq(missions.objectifId, filters.goalId));
  }

  const creator = db
    .select({
      id: agents.id,
      name: agents.name,
      role: agents.role,
    })
    .from(agents)
    .as("creator");

  const assignee = db
    .select({
      id: agents.id,
      name: agents.name,
      role: agents.role,
    })
    .from(agents)
    .as("assignee");

  const flowData = await db
    .select({
      creatorId: missions.createdByAgentId,
      creatorName: sql<string>`creator.name`,
      creatorRole: sql<string>`creator.role`,
      assigneeId: missions.assigneeAgentId,
      assigneeName: sql<string>`assignee.name`,
      assigneeRole: sql<string>`assignee.role`,
      missionCount: count(),
      doneCount: sql<number>`count(*) filter (where ${missions.status} = 'done')`,
      blockedCount: sql<number>`count(*) filter (where ${missions.status} = 'blocked')`,
    })
    .from(missions)
    .leftJoin(creator, eq(missions.createdByAgentId, sql`creator.id`))
    .leftJoin(assignee, eq(missions.assigneeAgentId, sql`assignee.id`))
    .where(and(...conditions, sql`${missions.createdByAgentId} is not null`, sql`${missions.assigneeAgentId} is not null`))
    .groupBy(
      missions.createdByAgentId,
      sql`creator.name`,
      sql`creator.role`,
      missions.assigneeAgentId,
      sql`assignee.name`,
      sql`assignee.role`,
    )
    .orderBy(sql`count(*) desc`);

  const nodeSet = new Map<string, { id: string; name: string; role: string }>();
  const edges = [];

  for (const row of flowData) {
    if (row.creatorId && row.creatorName) {
      nodeSet.set(row.creatorId, { id: row.creatorId, name: row.creatorName, role: row.creatorRole });
    }
    if (row.assigneeId && row.assigneeName) {
      nodeSet.set(row.assigneeId, { id: row.assigneeId, name: row.assigneeName, role: row.assigneeRole });
    }
    edges.push({
      source: row.creatorId,
      target: row.assigneeId,
      missionCount: row.missionCount,
      doneCount: row.doneCount,
      blockedCount: row.blockedCount,
    });
  }

  return {
    nodes: Array.from(nodeSet.values()),
    edges,
  };
}

export async function getPulseStats(
  orgId: string,
  filters: DateRangeFilter & { period?: "day" | "week" | "month" },
  pagination: PaginationOpts,
) {
  const db = getDatabase();
  const period = filters.period ?? "day";
  const dateFormat =
    period === "day"
      ? "YYYY-MM-DD"
      : period === "week"
        ? "IYYY-IW"
        : "YYYY-MM";

  const conditions = [
    eq(pulses.organisationId, orgId),
    ...buildDateConditions(pulses, filters),
  ];

  if (filters.agentId) {
    conditions.push(eq(pulses.agentId, filters.agentId));
  }

  const where = and(...conditions);

  // Fetch raw rows and bucket in memory — PGlite trips on the same
  // date_trunc expression appearing in both SELECT and GROUP BY.
  const rawRows = await db
    .select({
      createdAt: pulses.createdAt,
      status: pulses.status,
      durationMs: pulses.durationMs,
    })
    .from(pulses)
    .where(where);

  const periodMap = new Map<
    string,
    { total: number; completed: number; failed: number; durations: number[] }
  >();
  for (const row of rawRows) {
    const bucketKey = formatBucket(row.createdAt as Date, dateFormat);
    const entry = periodMap.get(bucketKey) ?? {
      total: 0,
      completed: 0,
      failed: 0,
      durations: [],
    };
    entry.total += 1;
    if (row.status === "completed") entry.completed += 1;
    if (row.status === "failed") entry.failed += 1;
    if (typeof row.durationMs === "number") entry.durations.push(row.durationMs);
    periodMap.set(bucketKey, entry);
  }

  const sorted = Array.from(periodMap.entries()).sort(([a], [b]) =>
    a < b ? 1 : a > b ? -1 : 0,
  );
  const paged = sorted.slice(
    (pagination.page - 1) * pagination.limit,
    pagination.page * pagination.limit,
  );

  const tokenStats = await db
    .select({
      totalTokensIn: sum(pulseMetrics.tokensIn).mapWith(Number),
      totalTokensOut: sum(pulseMetrics.tokensOut).mapWith(Number),
      avgLatencyMs: sql<number>`round(avg(${pulseMetrics.latencyMs})::numeric, 0)`,
      totalCost: sum(pulseMetrics.cost).mapWith(Number),
      totalPulses: count(),
    })
    .from(pulseMetrics)
    .innerJoin(pulses, eq(pulseMetrics.pulseId, pulses.id))
    .where(where);

  const [totals] = tokenStats;

  return {
    data: paged.map(([periodKey, entry]) => ({
      period: periodKey,
      totalPulses: entry.total,
      completedPulses: entry.completed,
      failedPulses: entry.failed,
      avgDurationMs:
        entry.durations.length > 0
          ? Math.round(entry.durations.reduce((a, b) => a + b, 0) / entry.durations.length)
          : null,
      maxDurationMs: entry.durations.length > 0 ? Math.max(...entry.durations) : null,
      minDurationMs: entry.durations.length > 0 ? Math.min(...entry.durations) : null,
    })),
    summary: {
      totalTokensIn: totals?.totalTokensIn ?? 0,
      totalTokensOut: totals?.totalTokensOut ?? 0,
      avgLatencyMs: totals?.avgLatencyMs ?? 0,
      totalCost: totals?.totalCost ?? 0,
      totalPulses: totals?.totalPulses ?? 0,
    },
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
    },
  };
}
