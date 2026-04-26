import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PulseTrigger } from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import { useRealtimeEvent } from "../../lib/realtime.js";

interface PulseUpdatePayload {
  pulseId: string;
  agentId: string;
  organisationId: string;
  missionId: string | null;
  status: string;
  finishedAt: string | null;
}

interface PulseLogChunkPayload {
  pulseId: string;
  stream: "stdout" | "stderr";
  chunk: string;
  at: string;
}

export interface PulseStreamChunk {
  stream: "stdout" | "stderr";
  text: string;
  at: string;
}

export interface PulseListItem {
  id: string;
  agentId: string;
  agentName: string;
  missionId: string | null;
  missionTitle: string | null;
  status: string;
  type: string;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  tokensIn: number;
  tokensOut: number;
  cost: number;
}

export interface PulseDetail extends PulseListItem {
  triggeredBy: string;
  config: Record<string, unknown>;
  metadata: Record<string, unknown>;
  errorMessage: string | null;
  simulation: boolean;
}

export interface PulseLog {
  id: string;
  pulseId: string;
  level: string;
  message: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export type PulseStatus = "pending" | "running" | "success" | "failed" | "cancelled";

export const PULSE_STATUS_LABELS: Record<PulseStatus, string> = {
  pending: "En attente",
  running: "En cours",
  success: "Succès",
  failed: "Échoué",
  cancelled: "Annulé",
};

export const PULSE_TRIGGER_LABELS: Record<PulseTrigger, string> = {
  schedule: "Planifié",
  event: "Événement",
  mention: "Mention",
  webhook: "Webhook",
  manual: "Manuel",
};

export interface PulseFilters {
  status?: PulseStatus[];
  search?: string;
}

export interface PulseSortField {
  field: "agentName" | "status" | "startedAt" | "durationMs" | "cost";
  direction: "asc" | "desc";
}

const PAGE_SIZE = 50;

const statusOrder: Record<string, number> = { pending: 0, running: 1, success: 2, failed: 3, cancelled: 4 };

function matchesFilters(p: PulseListItem, filters: PulseFilters): boolean {
  if (filters.status?.length && !filters.status.includes(p.status as PulseStatus)) return false;
  if (filters.search) {
    const q = filters.search.toLowerCase();
    if (!p.agentName.toLowerCase().includes(q) && !(p.missionTitle ?? "").toLowerCase().includes(q) && !p.id.toLowerCase().includes(q)) return false;
  }
  return true;
}

function compareField(a: PulseListItem, b: PulseListItem, field: PulseSortField["field"]): number {
  switch (field) {
    case "agentName": return a.agentName.localeCompare(b.agentName);
    case "status": return (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99);
    case "startedAt": return new Date(a.startedAt ?? 0).getTime() - new Date(b.startedAt ?? 0).getTime();
    case "durationMs": return (a.durationMs ?? 0) - (b.durationMs ?? 0);
    case "cost": return a.cost - b.cost;
    default: return 0;
  }
}

function sortPulses(items: PulseListItem[], sorts: PulseSortField[]): PulseListItem[] {
  if (!sorts.length) return items;
  return [...items].sort((a, b) => {
    for (const s of sorts) {
      const cmp = compareField(a, b, s.field);
      if (cmp !== 0) return s.direction === "desc" ? -cmp : cmp;
    }
    return 0;
  });
}

interface UsePulsesOptions {
  filters: PulseFilters;
  sorts: PulseSortField[];
}

interface UsePulsesResult {
  pulses: PulseListItem[];
  allFiltered: PulseListItem[];
  loading: boolean;
  error: string | null;
  total: number;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
}

export function usePulses({ filters, sorts }: UsePulsesOptions): UsePulsesResult {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);

  const queryKey = ["pulses", orgId, filters.status, filters.search];

  const { data: allPulses = [], isLoading: loading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.status?.length) params.set("status", filters.status.join(","));
      return apiFetch<{ data: PulseListItem[] }>(
        `/api/v1/organisations/${orgId}/pulses?${params}`,
      ).then((res) => res.data);
    },
  });

  // Any pulse status change in the org invalidates every `pulses` list query,
  // regardless of filters — tanstack matches on key prefix.
  useRealtimeEvent<PulseUpdatePayload>("pulse:updated", (payload) => {
    if (payload.organisationId !== orgId) return;
    queryClient.invalidateQueries({ queryKey: ["pulses"] });
    queryClient.invalidateQueries({ queryKey: ["pulse-run", payload.pulseId] });
    queryClient.invalidateQueries({ queryKey: ["pulse-run-logs", payload.pulseId] });
  });

  const allFiltered = useMemo(() => {
    const filtered = allPulses.filter((p) => matchesFilters(p, filters));
    return sortPulses(filtered, sorts);
  }, [allPulses, filters, sorts]);

  const pulses = useMemo(() => {
    return allFiltered.slice(0, (page + 1) * PAGE_SIZE);
  }, [allFiltered, page]);

  const hasMore = pulses.length < allFiltered.length;

  const loadMore = useCallback(() => {
    if (hasMore) setPage((p) => p + 1);
  }, [hasMore]);

  return {
    pulses,
    allFiltered,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    total: allFiltered.length,
    hasMore,
    loadMore,
    refresh: () => { setPage(0); refetch(); },
  };
}

interface UsePulseDetailResult {
  pulse: PulseDetail | null;
  logs: PulseLog[];
  streamChunks: PulseStreamChunk[];
  loading: boolean;
  logsLoading: boolean;
  error: string | null;
  refreshLogs: () => void;
  cancel: () => Promise<void>;
}

export function usePulseDetail(runId: string | undefined): UsePulseDetailResult {
  const queryClient = useQueryClient();
  const [streamChunks, setStreamChunks] = useState<PulseStreamChunk[]>([]);

  // Fresh pulse id → new stream buffer. Swapping runIds on the same component
  // (e.g. navigating pulse-detail → pulse-detail via <Link>) used to bleed
  // the old stream into the new view.
  useEffect(() => {
    setStreamChunks([]);
  }, [runId]);

  useRealtimeEvent<PulseLogChunkPayload>("pulse:log:chunk", (payload) => {
    if (!runId || payload.pulseId !== runId) return;
    setStreamChunks((prev) => {
      // Cap memory use for very chatty runs; the full transcript is still
      // available in pulses.metadata.output once the pulse completes.
      const next = [...prev, { stream: payload.stream, text: payload.chunk, at: payload.at }];
      return next.length > 500 ? next.slice(-500) : next;
    });
  });

  const { data: pulse = null, isLoading: loading, error } = useQuery({
    queryKey: ["pulse-run", runId],
    queryFn: () => apiFetch<PulseDetail>(`/api/v1/pulse-runs/${runId}`),
    enabled: !!runId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "pending" || status === "running" ? 3000 : false;
    },
  });

  // Socket push complements the polling fallback: the UI reacts immediately
  // when the worker publishes a status transition, and the polling stops
  // itself once the query sees a terminal status.
  useRealtimeEvent<PulseUpdatePayload>("pulse:updated", (payload) => {
    if (!runId || payload.pulseId !== runId) return;
    queryClient.invalidateQueries({ queryKey: ["pulse-run", runId] });
    queryClient.invalidateQueries({ queryKey: ["pulse-run-logs", runId] });
  });

  const { data: logs = [], isLoading: logsLoading, refetch: refetchLogs } = useQuery({
    queryKey: ["pulse-run-logs", runId],
    queryFn: () => apiFetch<PulseLog[]>(`/api/v1/pulse-runs/${runId}/logs`),
    enabled: !!runId,
    refetchInterval: () => {
      const pulseStatus = queryClient.getQueryData<PulseDetail>(["pulse-run", runId])?.status;
      return pulseStatus === "pending" || pulseStatus === "running" ? 2000 : false;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiFetch(`/api/v1/pulse-runs/${runId}/cancel`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pulse-run", runId] });
      queryClient.invalidateQueries({ queryKey: ["pulse-run-logs", runId] });
    },
  });

  return {
    pulse,
    logs,
    streamChunks,
    loading,
    logsLoading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    refreshLogs: () => refetchLogs(),
    cancel: async () => { await cancelMutation.mutateAsync(); },
  };
}

interface AgentOption {
  id: string;
  name: string;
}

export function useAgentOptions(): AgentOption[] {
  const orgId = useCurrentOrgId();
  const { data = [] } = useQuery({
    queryKey: ["agents-for-pulse", orgId],
    queryFn: () =>
      apiFetch<{ data: AgentOption[] }>(`/api/v1/organisations/${orgId}/agents`)
        .then((r) => r.data)
        .catch(() => [] as AgentOption[]),
  });
  return data;
}

interface TriggerPulseParams {
  agentId: string;
  trigger: PulseTrigger;
  missionId?: string;
  prompt?: string;
  config?: Record<string, unknown>;
  dryRun?: boolean;
}

export function useTriggerPulse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ agentId, ...body }: TriggerPulseParams) =>
      apiFetch<PulseDetail>(`/api/v1/agents/${agentId}/pulse`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pulses"] });
    },
  });
}
