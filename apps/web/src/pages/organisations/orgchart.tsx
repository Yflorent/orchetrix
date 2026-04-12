import { useState, useCallback } from "react";
import { OrgChart, type OrgAgent, type ColorMode } from "@orchestrix/ui/org-chart";

const DEMO_AGENTS: OrgAgent[] = [
  { id: "ceo", name: "Alice Martin", title: "CEO", role: "ceo", status: "running", reportsTo: null, department: "Direction" },
  { id: "cto", name: "Bruno Lefevre", title: "CTO", role: "cto", status: "running", reportsTo: "ceo", department: "Direction" },
  { id: "vp-product", name: "Clara Dupont", title: "VP Product", role: "manager", status: "idle", reportsTo: "ceo", department: "Produit" },
  { id: "lead-fe", name: "David Moreau", title: "Tech Lead Frontend", role: "engineer", status: "running", reportsTo: "cto", department: "Engineering" },
  { id: "lead-be", name: "Emma Petit", title: "Tech Lead Backend", role: "engineer", status: "running", reportsTo: "cto", department: "Engineering" },
  { id: "designer", name: "Francois Roux", title: "UX Designer", role: "designer", status: "idle", reportsTo: "vp-product", department: "Produit" },
  { id: "pm", name: "Gabrielle Simon", title: "Product Manager", role: "manager", status: "running", reportsTo: "vp-product", department: "Produit" },
  { id: "dev-fe-1", name: "Hugo Bernard", title: "Dev Frontend Senior", role: "engineer", status: "running", reportsTo: "lead-fe", department: "Engineering" },
  { id: "dev-fe-2", name: "Isabelle Duval", title: "Dev Frontend Junior", role: "engineer", status: "paused", reportsTo: "lead-fe", department: "Engineering" },
  { id: "dev-be-1", name: "Jean Laurent", title: "Dev Backend Senior", role: "engineer", status: "running", reportsTo: "lead-be", department: "Engineering" },
  { id: "dev-be-2", name: "Karine Thomas", title: "Dev Backend", role: "engineer", status: "error", reportsTo: "lead-be", department: "Engineering" },
  { id: "ops", name: "Louis Robert", title: "DevOps Lead", role: "ops", status: "running", reportsTo: "cto", department: "Ops" },
  { id: "analyst", name: "Marie Richard", title: "Data Analyst", role: "analyst", status: "idle", reportsTo: "vp-product", department: "Produit" },
];

export function OrgChartPage() {
  const [agents, setAgents] = useState(DEMO_AGENTS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>("role");

  const selectedAgent = selectedId ? agents.find((a) => a.id === selectedId) : null;

  const handleHierarchyChange = useCallback((agentId: string, newReportsTo: string | null) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, reportsTo: newReportsTo } : a)),
    );
  }, []);

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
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
          agents={agents}
          selectedAgentId={selectedId}
          onSelectionChange={setSelectedId}
          onHierarchyChange={handleHierarchyChange}
          colorMode={colorMode}
          className="h-full"
        />
      </div>
    </div>
  );
}
