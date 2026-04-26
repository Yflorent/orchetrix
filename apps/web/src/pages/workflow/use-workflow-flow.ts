import { useState, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import type { WorkflowData } from "./types.js";

export interface WorkflowFilters {
  projectId: string | null;
  agentId: string | null;
  status: string | null;
  search: string;
}

export function useWorkflowFlow() {
  const [filters, setFilters] = useState<WorkflowFilters>({
    projectId: null,
    agentId: null,
    status: null,
    search: "",
  });

  const orgId = useCurrentOrgId();
  const { data, isLoading: loading } = useQuery({
    queryKey: ["workflow", orgId],
    queryFn: () => apiFetch<WorkflowData>(`/api/v1/organisations/${orgId}/workflow`),
  });

  const filtered = useMemo(() => {
    if (!data) return null;
    let missions = data.missions;
    if (filters.projectId) {
      missions = missions.filter((m) => m.projectId === filters.projectId);
    }
    if (filters.agentId) {
      missions = missions.filter((m) => m.assigneeAgentId === filters.agentId);
    }
    if (filters.status) {
      missions = missions.filter((m) => m.status === filters.status);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      missions = missions.filter(
        (m) => m.title.toLowerCase().includes(q) || m.identifier.toLowerCase().includes(q),
      );
    }
    const agentIds = new Set(missions.map((m) => m.assigneeAgentId).filter(Boolean));
    const projectIds = new Set(missions.map((m) => m.projectId).filter(Boolean));
    const objectifIds = new Set(missions.map((m) => m.objectifId).filter(Boolean));
    const sprintIds = new Set(missions.map((m) => m.sprintId).filter(Boolean));

    return {
      ...data,
      missions,
      agents: filters.agentId
        ? data.agents.filter((a) => a.id === filters.agentId)
        : data.agents.filter((a) => agentIds.has(a.id) || a.role === "ceo" || a.role === "cto" || a.role === "vp"),
      projects: data.projects.filter((p) => projectIds.has(p.id)),
      objectifs: data.objectifs.filter((o) => objectifIds.has(o.id)),
      sprints: data.sprints.filter((s) => sprintIds.has(s.id)),
    };
  }, [data, filters]);

  const updateFilter = useCallback(<K extends keyof WorkflowFilters>(key: K, value: WorkflowFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ projectId: null, agentId: null, status: null, search: "" });
  }, []);

  return { data: filtered, allData: data ?? null, loading, filters, updateFilter, resetFilters };
}
