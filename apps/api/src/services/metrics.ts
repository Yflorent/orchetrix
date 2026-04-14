import { eq, and, gte, lte, lt, desc, sql, type SQL } from "drizzle-orm";
import { getDatabase, metricsRaw, metricsHourly, metricsDaily } from "@orchestrix/db";

export interface MetricEntry {
  organisationId: string;
  agentId?: string | null;
  missionId?: string | null;
  name: string;
  source: string;
  value: string;
  unit?: string | null;
  tags?: Record<string, unknown>;
  timestamp: Date;
}

export async function collectMetric(entry: MetricEntry) {
  const db = getDatabase();
  const [row] = await db
    .insert(metricsRaw)
    .values({
      organisationId: entry.organisationId,
      agentId: entry.agentId ?? null,
      missionId: entry.missionId ?? null,
      name: entry.name,
      source: entry.source,
      value: entry.value,
      unit: entry.unit ?? null,
      tags: entry.tags ?? {},
      timestamp: entry.timestamp,
    })
    .returning();
  return row!;
}

export async function collectMetricsBatch(entries: MetricEntry[]) {
  if (entries.length === 0) return [];
  const db = getDatabase();
  const rows = await db
    .insert(metricsRaw)
    .values(
      entries.map((e) => ({
        organisationId: e.organisationId,
        agentId: e.agentId ?? null,
        missionId: e.missionId ?? null,
        name: e.name,
        source: e.source,
        value: e.value,
        unit: e.unit ?? null,
        tags: e.tags ?? {},
        timestamp: e.timestamp,
      })),
    )
    .returning();
  return rows;
}

export interface MetricQueryFilters {
  organisationId: string;
  name?: string;
  source?: string;
  agentId?: string;
  missionId?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
  limit?: number;
}

export async function queryMetricsRaw(filters: MetricQueryFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 50, 200);

  const conditions: SQL[] = [eq(metricsRaw.organisationId, filters.organisationId)];

  if (filters.name) {
    conditions.push(eq(metricsRaw.name, filters.name));
  }
  if (filters.source) {
    conditions.push(eq(metricsRaw.source, filters.source));
  }
  if (filters.agentId) {
    conditions.push(eq(metricsRaw.agentId, filters.agentId));
  }
  if (filters.missionId) {
    conditions.push(eq(metricsRaw.missionId, filters.missionId));
  }
  if (filters.from) {
    conditions.push(gte(metricsRaw.timestamp, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(metricsRaw.timestamp, filters.to));
  }
  if (filters.cursor) {
    conditions.push(lt(metricsRaw.timestamp, new Date(filters.cursor)));
  }

  const rows = await db
    .select()
    .from(metricsRaw)
    .where(and(...conditions))
    .orderBy(desc(metricsRaw.timestamp))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const data = hasMore ? rows.slice(0, pageSize) : rows;
  const nextCursor = hasMore && data.length > 0 ? data[data.length - 1]!.timestamp.toISOString() : null;

  return { data, nextCursor, hasMore };
}

export interface AggregatedQueryFilters {
  organisationId: string;
  name?: string;
  source?: string;
  agentId?: string;
  from?: Date;
  to?: Date;
  limit?: number;
}

export async function queryMetricsHourly(filters: AggregatedQueryFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 168, 720);

  const conditions: SQL[] = [eq(metricsHourly.organisationId, filters.organisationId)];

  if (filters.name) conditions.push(eq(metricsHourly.name, filters.name));
  if (filters.source) conditions.push(eq(metricsHourly.source, filters.source));
  if (filters.agentId) conditions.push(eq(metricsHourly.agentId, filters.agentId));
  if (filters.from) conditions.push(gte(metricsHourly.bucketHour, filters.from));
  if (filters.to) conditions.push(lte(metricsHourly.bucketHour, filters.to));

  const rows = await db
    .select()
    .from(metricsHourly)
    .where(and(...conditions))
    .orderBy(desc(metricsHourly.bucketHour))
    .limit(pageSize);

  return { data: rows };
}

export async function queryMetricsDaily(filters: AggregatedQueryFilters) {
  const db = getDatabase();
  const pageSize = Math.min(filters.limit ?? 90, 365);

  const conditions: SQL[] = [eq(metricsDaily.organisationId, filters.organisationId)];

  if (filters.name) conditions.push(eq(metricsDaily.name, filters.name));
  if (filters.source) conditions.push(eq(metricsDaily.source, filters.source));
  if (filters.agentId) conditions.push(eq(metricsDaily.agentId, filters.agentId));
  if (filters.from) conditions.push(gte(metricsDaily.bucketDay, filters.from));
  if (filters.to) conditions.push(lte(metricsDaily.bucketDay, filters.to));

  const rows = await db
    .select()
    .from(metricsDaily)
    .where(and(...conditions))
    .orderBy(desc(metricsDaily.bucketDay))
    .limit(pageSize);

  return { data: rows };
}

export async function aggregateHourly(organisationId: string, hourStart: Date) {
  const db = getDatabase();
  const hourEnd = new Date(hourStart.getTime() + 60 * 60 * 1000);

  const aggregated = await db
    .select({
      organisationId: metricsRaw.organisationId,
      agentId: metricsRaw.agentId,
      name: metricsRaw.name,
      source: metricsRaw.source,
      unit: metricsRaw.unit,
      count: sql<number>`count(*)`.as("count"),
      sumValue: sql<string>`sum(${metricsRaw.value}::numeric)`.as("sum_value"),
      minValue: sql<string>`min(${metricsRaw.value}::numeric)`.as("min_value"),
      maxValue: sql<string>`max(${metricsRaw.value}::numeric)`.as("max_value"),
      avgValue: sql<string>`avg(${metricsRaw.value}::numeric)`.as("avg_value"),
    })
    .from(metricsRaw)
    .where(
      and(
        eq(metricsRaw.organisationId, organisationId),
        gte(metricsRaw.timestamp, hourStart),
        lt(metricsRaw.timestamp, hourEnd),
      ),
    )
    .groupBy(metricsRaw.organisationId, metricsRaw.agentId, metricsRaw.name, metricsRaw.source, metricsRaw.unit);

  if (aggregated.length === 0) return [];

  const rows = await db
    .insert(metricsHourly)
    .values(
      aggregated.map((row) => ({
        organisationId: row.organisationId,
        agentId: row.agentId,
        name: row.name,
        source: row.source,
        bucketHour: hourStart,
        count: row.count,
        sumValue: row.sumValue,
        minValue: row.minValue,
        maxValue: row.maxValue,
        avgValue: row.avgValue,
        unit: row.unit,
      })),
    )
    .returning();

  return rows;
}

export async function aggregateDaily(organisationId: string, dayStart: Date) {
  const db = getDatabase();
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const aggregated = await db
    .select({
      organisationId: metricsHourly.organisationId,
      agentId: metricsHourly.agentId,
      name: metricsHourly.name,
      source: metricsHourly.source,
      unit: metricsHourly.unit,
      count: sql<number>`sum(${metricsHourly.count})`.as("count"),
      sumValue: sql<string>`sum(${metricsHourly.sumValue}::numeric)`.as("sum_value"),
      minValue: sql<string>`min(${metricsHourly.minValue}::numeric)`.as("min_value"),
      maxValue: sql<string>`max(${metricsHourly.maxValue}::numeric)`.as("max_value"),
      avgValue: sql<string>`(sum(${metricsHourly.avgValue}::numeric * ${metricsHourly.count}) / nullif(sum(${metricsHourly.count}), 0))`.as("avg_value"),
    })
    .from(metricsHourly)
    .where(
      and(
        eq(metricsHourly.organisationId, organisationId),
        gte(metricsHourly.bucketHour, dayStart),
        lt(metricsHourly.bucketHour, dayEnd),
      ),
    )
    .groupBy(metricsHourly.organisationId, metricsHourly.agentId, metricsHourly.name, metricsHourly.source, metricsHourly.unit);

  if (aggregated.length === 0) return [];

  const rows = await db
    .insert(metricsDaily)
    .values(
      aggregated.map((row) => ({
        organisationId: row.organisationId,
        agentId: row.agentId,
        name: row.name,
        source: row.source,
        bucketDay: dayStart,
        count: row.count,
        sumValue: row.sumValue,
        minValue: row.minValue,
        maxValue: row.maxValue,
        avgValue: row.avgValue,
        unit: row.unit,
      })),
    )
    .returning();

  return rows;
}
