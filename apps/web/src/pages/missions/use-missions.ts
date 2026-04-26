import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MissionListItem,
  MissionListResponse,
  MissionFilters,
  MissionPriority,
  MissionSortField,
} from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import { useRealtimeEvent } from "../../lib/realtime.js";

interface MissionUpdatePayload {
  missionId: string;
  organisationId: string;
  status?: string;
  assigneeAgentId?: string | null;
}

interface PulseUpdatePayload {
  pulseId: string;
  agentId: string;
  organisationId: string;
  missionId: string | null;
  status: string;
  finishedAt: string | null;
}

const PAGE_SIZE = 50;

function matchesFilters(m: MissionListItem, filters: MissionFilters): boolean {
  if (filters.status?.length && !filters.status.includes(m.status)) return false;
  if (filters.priority?.length && !filters.priority.includes(m.priority)) return false;
  if (filters.assigneeAgentId && m.assigneeAgentId !== filters.assigneeAgentId) return false;
  if (filters.labels?.length && !filters.labels.some((lid) => m.labels.some((l) => l.id === lid))) return false;
  if (filters.dateFrom && m.createdAt < filters.dateFrom) return false;
  if (filters.dateTo && m.createdAt > filters.dateTo) return false;
  if (filters.search) {
    const q = filters.search.toLowerCase();
    if (!m.title.toLowerCase().includes(q) && !m.identifier.toLowerCase().includes(q)) return false;
  }
  return true;
}

const statusOrder: Record<string, number> = { backlog: 0, todo: 1, in_progress: 2, in_review: 3, blocked: 4, done: 5, cancelled: 6 };
const priorityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function compareField(a: MissionListItem, b: MissionListItem, field: MissionSortField["field"]): number {
  switch (field) {
    case "identifier": return a.identifier.localeCompare(b.identifier);
    case "title": return a.title.localeCompare(b.title);
    case "status": return (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99);
    case "priority": return (priorityOrder[a.priority] ?? 99) - (priorityOrder[b.priority] ?? 99);
    case "assigneeAgent": return (a.assigneeAgent?.name ?? "").localeCompare(b.assigneeAgent?.name ?? "");
    case "createdAt": return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    case "dueDate": {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    }
    default: return 0;
  }
}

function sortMissions(items: MissionListItem[], sorts: MissionSortField[]): MissionListItem[] {
  if (!sorts.length) return items;
  return [...items].sort((a, b) => {
    for (const s of sorts) {
      const cmp = compareField(a, b, s.field);
      if (cmp !== 0) return s.direction === "desc" ? -cmp : cmp;
    }
    return 0;
  });
}

interface UseMissionsOptions {
  filters: MissionFilters;
  sorts: MissionSortField[];
}

interface UseMissionsResult {
  missions: MissionListItem[];
  allFiltered: MissionListItem[];
  loading: boolean;
  error: string | null;
  total: number;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
}

export function useMissions({ filters, sorts }: UseMissionsOptions): UseMissionsResult {
  const orgId = useCurrentOrgId();
  const qc = useQueryClient();
  const [page, setPage] = useState(0);

  const queryKey = ["missions", orgId, filters.search, filters.status, filters.priority];

  const { data: allMissions = [], isLoading: loading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.search) params.set("search", filters.search);
      if (filters.status?.length) params.set("status", filters.status.join(","));
      if (filters.priority?.length) params.set("priority", filters.priority.join(","));
      return apiFetch<MissionListResponse>(
        `/api/v1/organisations/${orgId}/missions?${params}`,
      ).then((res) => res.data);
    },
  });

  useRealtimeEvent<MissionUpdatePayload>("mission:updated", (payload) => {
    if (payload.organisationId !== orgId) return;
    qc.invalidateQueries({ queryKey: ["missions"] });
    qc.invalidateQueries({ queryKey: ["mission", payload.missionId] });
  });

  // Pulse transitions on a mission-linked agent often reflect mission progress
  // (status bubble, last-run timestamp etc.), so refresh the list too.
  useRealtimeEvent<PulseUpdatePayload>("pulse:updated", (payload) => {
    if (payload.organisationId !== orgId) return;
    if (!payload.missionId) return;
    qc.invalidateQueries({ queryKey: ["missions"] });
  });

  const allFiltered = useMemo(() => {
    const filtered = allMissions.filter((m) => matchesFilters(m, filters));
    return sortMissions(filtered, sorts);
  }, [allMissions, filters, sorts]);

  const missions = useMemo(() => {
    return allFiltered.slice(0, (page + 1) * PAGE_SIZE);
  }, [allFiltered, page]);

  const hasMore = missions.length < allFiltered.length;

  const loadMore = useCallback(() => {
    if (hasMore) setPage((p) => p + 1);
  }, [hasMore]);

  return {
    missions,
    allFiltered,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    total: allFiltered.length,
    hasMore,
    loadMore,
    refresh: () => { setPage(0); refetch(); },
  };
}

export function useUpdateMissionStatus() {
  const orgId = useCurrentOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch<MissionListItem>(
        `/api/v1/organisations/${orgId}/missions/${id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      ),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ["missions"] });
      const previous = qc.getQueriesData<MissionListItem[]>({ queryKey: ["missions"] });
      qc.setQueriesData<MissionListItem[]>({ queryKey: ["missions"] }, (old) =>
        old?.map((m) => (m.id === id ? { ...m, status: status as MissionListItem["status"] } : m)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      context?.previous.forEach(([key, data]) => {
        qc.setQueryData(key, data);
      });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["missions"] });
    },
  });
}

export interface CreateMissionPayload {
  title: string;
  description?: string;
  priority?: MissionPriority;
  assigneeAgentId?: string;
  dueDate?: string;
}

export function useCreateMission() {
  const orgId = useCurrentOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateMissionPayload) =>
      apiFetch<MissionListItem>(
        `/api/v1/organisations/${orgId}/missions`,
        { method: "POST", body: JSON.stringify(payload) },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["missions"] });
    },
  });
}
