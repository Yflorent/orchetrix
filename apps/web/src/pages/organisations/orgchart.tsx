import { useState, useCallback, useMemo } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { OrgChart, type OrgAgent, type ColorMode, type AgentRole as OrgAgentRole } from "@orchestrix/ui/org-chart";
import { fadeIn } from "@orchestrix/ui";
import type { Agent } from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";

const ROLE_MAP: Record<string, OrgAgentRole> = {
  ceo: "ceo",
  cto: "cto",
  vp: "manager",
  director: "manager",
  manager: "manager",
  lead: "manager",
  developer: "engineer",
  ic: "engineer",
  qa: "engineer",
  designer: "designer",
};

function toOrgAgent(agent: Agent): OrgAgent {
  return {
    id: agent.id,
    name: agent.name,
    title: agent.title ?? undefined,
    role: ROLE_MAP[agent.role] ?? "engineer",
    status: agent.status as OrgAgent["status"],
    icon: agent.icon,
    reportsTo: agent.reportsTo,
  };
}

interface AgentsResponse {
  data: Agent[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function OrgChartPage() {
  const { orgId } = useParams<{ orgId?: string }>();
  const resolvedOrgId = orgId || localStorage.getItem("orgId") || "default";

  const { data, isLoading, error } = useQuery({
    queryKey: ["org-agents", resolvedOrgId],
    queryFn: () =>
      apiFetch<AgentsResponse>(`/api/v1/organisations/${resolvedOrgId}/agents?limit=200`),
  });

  const agents = useMemo(
    () => (data?.data ?? []).map(toOrgAgent),
    [data],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>("role");
  const [localAgents, setLocalAgents] = useState<OrgAgent[] | null>(null);

  const displayAgents = localAgents ?? agents;
  const selectedAgent = selectedId ? displayAgents.find((a) => a.id === selectedId) : null;

  const handleHierarchyChange = useCallback((agentId: string, newReportsTo: string | null) => {
    setLocalAgents((prev) => {
      const base = prev ?? agents;
      return base.map((a) => (a.id === agentId ? { ...a, reportsTo: newReportsTo } : a));
    });
  }, [agents]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <div className="text-[var(--color-text-secondary)]">Chargement de l'organigramme…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <div className="text-red-500">
          Erreur lors du chargement des agents.
        </div>
      </div>
    );
  }

  if (agents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] gap-2">
        <div className="text-[var(--color-text-secondary)]">
          Aucun agent dans cette organisation.
        </div>
      </div>
    );
  }

  return (
    <motion.div className="flex flex-col h-[calc(100vh-4rem)]" {...fadeIn}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Organigramme
          </h1>
          <div className="flex items-center gap-1 rounded-lg bg-[var(--color-bg-tertiary)] p-0.5">
            <button
              type="button"
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                colorMode === "role"
                  ? "bg-white text-[var(--color-text-primary)] shadow-sm"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
              onClick={() => setColorMode("role")}
            >
              Par role
            </button>
            <button
              type="button"
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                colorMode === "department"
                  ? "bg-white text-[var(--color-text-primary)] shadow-sm"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
              onClick={() => setColorMode("department")}
            >
              Par departement
            </button>
          </div>
        </div>

        {selectedAgent && (
          <div className="hidden sm:flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
            <span className="font-medium text-[var(--color-text-primary)]">
              {selectedAgent.name}
            </span>
            {selectedAgent.title && (
              <>
                <span className="text-[var(--color-text-tertiary)]">&middot;</span>
                <span>{selectedAgent.title}</span>
              </>
            )}
            {selectedAgent.department && (
              <>
                <span className="text-[var(--color-text-tertiary)]">&middot;</span>
                <span>{selectedAgent.department}</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0">
        <OrgChart
          agents={displayAgents}
          selectedAgentId={selectedId}
          onSelectionChange={setSelectedId}
          onHierarchyChange={handleHierarchyChange}
          colorMode={colorMode}
          className="h-full"
        />
      </div>
    </motion.div>
  );
}
