import { useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { MissionDependencyGraph, type GraphMission } from "@orchestrix/ui/mission-dependency-graph";
import { fadeIn } from "@orchestrix/ui";
import type { MissionStatus } from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

interface WorkflowResponse {
  agents: { id: string; name: string; icon: string | null }[];
  missions: {
    id: string;
    identifier: string;
    title: string;
    status: MissionStatus;
    priority: string;
    assigneeAgentId: string | null;
    parentId: string | null;
  }[];
}

function useGraphMissions() {
  const orgId = useCurrentOrgId();
  return useQuery({
    queryKey: ["dependency-graph", orgId],
    queryFn: async (): Promise<GraphMission[]> => {
      const workflow = await apiFetch<WorkflowResponse>(
        `/api/v1/organisations/${orgId}/workflow`,
      );
      const agentMap = new Map(
        workflow.agents.map((a) => [a.id, { id: a.id, name: a.name, icon: a.icon }]),
      );
      return workflow.missions.map((m) => ({
        id: m.id,
        identifier: m.identifier,
        title: m.title,
        status: m.status,
        priority: m.priority as GraphMission["priority"],
        assigneeAgent: m.assigneeAgentId ? agentMap.get(m.assigneeAgentId) ?? null : null,
        parentId: m.parentId,
        dependencies: [],
      }));
    },
  });
}

const STATUS_FILTER_OPTIONS: { value: MissionStatus; label: string; color: string }[] = [
  { value: "backlog", label: "Backlog", color: "#9ca3af" },
  { value: "todo", label: "A faire", color: "#3b82f6" },
  { value: "in_progress", label: "En cours", color: "#eab308" },
  { value: "in_review", label: "En revue", color: "#22c55e" },
  { value: "done", label: "Termine", color: "#10b981" },
  { value: "blocked", label: "Bloque", color: "#ef4444" },
];

export function DependencyGraphPage() {
  const navigate = useNavigate();
  const { data: missions = [] } = useGraphMissions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<Set<MissionStatus>>(new Set());

  const filteredMissions = useMemo(() => {
    if (statusFilter.size === 0) return missions;
    return missions.filter((m) => statusFilter.has(m.status));
  }, [missions, statusFilter]);

  const toggleStatus = useCallback((status: MissionStatus) => {
    setStatusFilter((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }, []);

  const selectedMission = useMemo(
    () => missions.find((m) => m.id === selectedId) ?? null,
    [missions, selectedId],
  );

  const handleMissionClick = useCallback(
    (_mission: GraphMission) => {},
    [],
  );

  return (
    <motion.div className="flex flex-col h-screen bg-[var(--color-bg-primary)]" {...fadeIn}>
      <div className="border-b border-[var(--color-border)] px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Graphe de dependances
          </h1>
          <div className="flex items-center gap-1.5">
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => toggleStatus(opt.value)}
                className="px-2 py-1 text-[11px] font-medium rounded-md border transition-all"
                style={{
                  borderColor: statusFilter.has(opt.value) ? opt.color : "var(--color-border)",
                  backgroundColor: statusFilter.has(opt.value) ? opt.color + "15" : "transparent",
                  color: statusFilter.has(opt.value) ? opt.color : "var(--color-text-tertiary)",
                }}
              >
                {opt.label}
              </button>
            ))}
            {statusFilter.size > 0 && (
              <button
                onClick={() => setStatusFilter(new Set())}
                className="px-2 py-1 text-[11px] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                Reinitialiser
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[var(--color-text-tertiary)]">
            {filteredMissions.length} missions
          </span>
          <div className="flex gap-1 border border-[var(--color-border)] rounded-lg overflow-hidden">
            <button
              onClick={() => navigate("/missions/list")}
              className="px-3 py-1.5 text-xs text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
            >
              Liste
            </button>
            <button
              onClick={() => navigate("/missions/board")}
              className="px-3 py-1.5 text-xs text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
            >
              Board
            </button>
            <button
              onClick={() => navigate("/missions/timeline")}
              className="px-3 py-1.5 text-xs text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
            >
              Timeline
            </button>
            <button className="px-3 py-1.5 text-xs bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] font-medium">
              Graphe
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1">
          <MissionDependencyGraph
            missions={filteredMissions}
            selectedMissionId={selectedId}
            onSelectionChange={setSelectedId}
            onMissionClick={handleMissionClick}
            className="h-full"
          />
        </div>

        <AnimatePresence>
        {selectedMission && (
          <motion.div
            key="detail-panel"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 288, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="border-l border-[var(--color-border)] bg-[var(--color-bg-primary)] p-4 overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-[var(--color-text-tertiary)] uppercase tracking-wider">
                {selectedMission.identifier}
              </span>
              <button
                onClick={() => setSelectedId(null)}
                className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] text-sm"
              >
                &times;
              </button>
            </div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">
              {selectedMission.title}
            </h3>
            <div className="space-y-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                  Statut
                </span>
                <p className="text-xs text-[var(--color-text-primary)] mt-0.5 capitalize">
                  {selectedMission.status.replace("_", " ")}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                  Priorite
                </span>
                <p className="text-xs text-[var(--color-text-primary)] mt-0.5 capitalize">
                  {selectedMission.priority}
                </p>
              </div>
              {selectedMission.assigneeAgent && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                    Assignee
                  </span>
                  <p className="text-xs text-[var(--color-text-primary)] mt-0.5">
                    {selectedMission.assigneeAgent.name}
                  </p>
                </div>
              )}
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                  Dependances ({selectedMission.dependencies.length})
                </span>
                {selectedMission.dependencies.length > 0 ? (
                  <ul className="mt-1 space-y-1">
                    {selectedMission.dependencies.map((dep: GraphMission["dependencies"][number]) => {
                      const source = missions.find((m) => m.id === dep.dependsOnId);
                      return (
                        <li key={dep.id} className="text-xs text-[var(--color-text-secondary)]">
                          <span className="font-medium">{source?.identifier ?? "?"}</span>
                          {" "}&rarr;{" "}
                          <span className="text-[10px] text-[var(--color-text-tertiary)]">
                            ({dep.type.replace(/_/g, " ")})
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">Aucune</p>
                )}
              </div>
              <button
                onClick={() => navigate(`/missions/${selectedMission.id}`)}
                className="w-full mt-2 px-3 py-2 text-xs font-medium text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 transition-colors"
              >
                Voir le detail
              </button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
