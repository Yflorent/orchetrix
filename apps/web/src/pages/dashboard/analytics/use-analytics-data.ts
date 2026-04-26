import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  AnalyticsFilters,
  AvgTimeResponse,
  CostResponse,
  ThroughputResponse,
  VelocityResponse,
  WidgetSource,
} from "./types.js";
import { apiFetch } from "../../../lib/api.js";
import { useCurrentOrgId } from "../../../lib/org-context.js";

function periodToDateRange(period: AnalyticsFilters["period"]): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date();
  const days = period === "7d" ? 7 : period === "14d" ? 14 : period === "30d" ? 30 : 90;
  start.setDate(start.getDate() - days);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

function buildQuery(filters: AnalyticsFilters, extra: Record<string, string | undefined> = {}): string {
  const { startDate, endDate } = periodToDateRange(filters.period);
  const params = new URLSearchParams({ startDate, endDate });
  if (filters.projectId) params.set("projectId", filters.projectId);
  if (filters.teamId) params.set("agentId", filters.teamId);
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
  }
  return params.toString();
}

interface Fetchable<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  usingMock: boolean;
  refresh: () => void;
}

function useAnalyticsEndpoint<T>(
  path: string,
  query: string,
): Fetchable<T> {
  const orgId = useCurrentOrgId();
  const { data = null, isLoading: loading, error, refetch } = useQuery({
    queryKey: ["analytics", orgId, path, query],
    queryFn: () =>
      apiFetch<T>(`/api/v1/organisations/${orgId}/analytics/${path}?${query}`).catch(() => null as T),
  });

  return {
    data,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    usingMock: false,
    refresh: () => { refetch(); },
  };
}

export function useVelocity(filters: AnalyticsFilters): Fetchable<VelocityResponse> {
  const query = useMemo(() => buildQuery(filters, { limit: "12" }), [filters]);
  return useAnalyticsEndpoint<VelocityResponse>("velocity", query);
}

export function useThroughput(
  filters: AnalyticsFilters,
  period: "day" | "week" | "month",
): Fetchable<ThroughputResponse> {
  const query = useMemo(
    () => buildQuery(filters, { period, limit: period === "day" ? "14" : "12" }),
    [filters, period],
  );
  return useAnalyticsEndpoint<ThroughputResponse>("throughput", query);
}

export function useAvgTime(
  filters: AnalyticsFilters,
  groupBy: "priority" | "project" | "agent",
): Fetchable<AvgTimeResponse> {
  const query = useMemo(() => buildQuery(filters, { groupBy }), [filters, groupBy]);
  return useAnalyticsEndpoint<AvgTimeResponse>("avg-time", query);
}

export function useCost(
  filters: AnalyticsFilters,
  groupBy: "goal" | "project" | "agent",
): Fetchable<CostResponse> {
  const query = useMemo(() => buildQuery(filters, { groupBy }), [filters, groupBy]);
  return useAnalyticsEndpoint<CostResponse>("cost", query);
}

const SOURCE_PATH_MAP: Record<WidgetSource, string> = {
  "analytics.velocity": "velocity",
  "analytics.throughput": "throughput",
  "analytics.avgTime": "avg-time",
  "analytics.cost": "cost",
};

type WidgetDataMap = {
  "analytics.velocity": VelocityResponse;
  "analytics.throughput": ThroughputResponse;
  "analytics.avgTime": AvgTimeResponse;
  "analytics.cost": CostResponse;
};

export function useWidgetData<S extends WidgetSource>(
  source: S,
  filters: AnalyticsFilters,
  extra: Record<string, string | undefined> = {},
): Fetchable<WidgetDataMap[S]> {
  const path = SOURCE_PATH_MAP[source];
  const query = useMemo(() => buildQuery(filters, extra), [filters, extra]);
  return useAnalyticsEndpoint<WidgetDataMap[S]>(path, query);
}
