import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import type {
  DashboardAgent,
  DashboardPulse,
  DashboardCostEntry,
  HourlyActivity,
} from "./types.js";

interface DashboardData {
  agents: DashboardAgent[];
  pulses: DashboardPulse[];
  dailyCosts: DashboardCostEntry[];
  hourlyActivity: HourlyActivity[];
}

interface UseDashboardResult {
  data: DashboardData;
  loading: boolean;
  error: string | null;
  lastRefresh: Date;
  refresh: () => void;
}

const EMPTY: DashboardData = {
  agents: [],
  pulses: [],
  dailyCosts: [],
  hourlyActivity: [],
};

export function useDashboard(pollIntervalMs = 30_000): UseDashboardResult {
  const orgId = useCurrentOrgId();
  const { data = EMPTY, isLoading: loading, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["dashboard", orgId],
    queryFn: async () => {
      const [agentsRes, pulsesRes, costsRes, activityRes] = await Promise.all([
        apiFetch<{ data: DashboardAgent[] } | DashboardAgent[]>(`/api/v1/organisations/${orgId}/agents`),
        apiFetch<{ data: DashboardPulse[] } | DashboardPulse[]>(`/api/v1/organisations/${orgId}/pulses?limit=20`).catch(() => ({ data: [] })),
        apiFetch<{ data: DashboardCostEntry[] } | DashboardCostEntry[]>(`/api/v1/organisations/${orgId}/analytics/costs?days=14`).catch(() => ({ data: [] })),
        apiFetch<{ data: HourlyActivity[] } | HourlyActivity[]>(`/api/v1/organisations/${orgId}/analytics/hourly-activity?hours=24`).catch(() => ({ data: [] })),
      ]);
      return {
        agents: Array.isArray(agentsRes) ? agentsRes : agentsRes.data ?? [],
        pulses: Array.isArray(pulsesRes) ? pulsesRes : pulsesRes.data ?? [],
        dailyCosts: Array.isArray(costsRes) ? costsRes : (costsRes as { data: DashboardCostEntry[] }).data ?? [],
        hourlyActivity: Array.isArray(activityRes) ? activityRes : (activityRes as { data: HourlyActivity[] }).data ?? [],
      };
    },
    refetchInterval: pollIntervalMs,
  });

  return {
    data,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    lastRefresh: new Date(dataUpdatedAt),
    refresh: () => { refetch(); },
  };
}
