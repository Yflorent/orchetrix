import { useState, useCallback, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { OrgChart, type OrgAgent, type ColorMode, type AgentRole as OrgAgentRole } from "@orchestrix/ui/org-chart";
import { fadeIn } from "@orchestrix/ui";
import type { Agent } from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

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

interface Organisation {
  id: string;
  name: string;
  slug: string;
  templateType: string;
}

interface OrgsResponse {
  data: Organisation[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function OrgChartPage() {
  const { orgId: paramOrgId } = useParams<{ orgId?: string }>();
  const storeOrgId = useCurrentOrgId();
  const resolvedOrgId = paramOrgId || storeOrgId;

  const { data: orgsData } = useQuery({
    queryKey: ["organisations-list"],
    queryFn: () => apiFetch<OrgsResponse>("/api/v1/organisations?limit=50"),
  });

  const orgs = orgsData?.data ?? [];
  const currentOrg = orgs.find((o) => o.id === resolvedOrgId);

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
          {orgs.length > 1 && (
            <select
              value={resolvedOrgId}
              onChange={(e) => {
                localStorage.setItem("orgId", e.target.value);
                window.location.href = `/organisations/orgchart/${e.target.value}`;
              }}
              className="h-8 px-2 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            {currentOrg?.name ?? "Organigramme"}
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
          <Link
            to={`/organisations/${resolvedOrgId}/settings`}
            className="px-3 py-1 rounded-md text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] transition-colors"
            title="Parametres"
          >
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </Link>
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
