import { useState, useCallback, useMemo } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { GanttTimeline } from "@orchestrix/ui/gantt-timeline";
import type { GanttMission } from "@orchestrix/shared";
import { pageTransition } from "@orchestrix/ui/animations";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

interface MissionListResponse {
  data: Array<{
    id: string;
    identifier: string;
    title: string;
    status: string;
    priority: string;
    assigneeAgentId: string | null;
    parentId: string | null;
    objectifId: string | null;
    projectId: string | null;
    dueDate: string | null;
    createdAt: string;
  }>;
}

interface WorkflowResponse {
  agents: { id: string; name: string; icon: string | null }[];
  projects: { id: string; name: string }[];
  objectifs: { id: string; title: string }[];
}

function useTimelineMissions() {
  const orgId = useCurrentOrgId();
  return useQuery({
    queryKey: ["timeline-missions", orgId],
    queryFn: async (): Promise<GanttMission[]> => {
      const [missionsRes, workflow] = await Promise.all([
        apiFetch<MissionListResponse>(`/api/v1/organisations/${orgId}/missions?limit=100`),
        apiFetch<WorkflowResponse>(`/api/v1/organisations/${orgId}/workflow`),
      ]);
      const agentMap = new Map(
        workflow.agents.map((a) => [a.id, { id: a.id, name: a.name, icon: a.icon }]),
      );
      const projectMap = new Map(workflow.projects.map((p) => [p.id, p.name]));
      const objectifMap = new Map(workflow.objectifs.map((o) => [o.id, o.title]));

      return missionsRes.data.map((m) => ({
        id: m.id,
        identifier: m.identifier,
        title: m.title,
        status: m.status as GanttMission["status"],
        priority: m.priority as GanttMission["priority"],
        startDate: m.createdAt.slice(0, 10),
        dueDate: m.dueDate ?? m.createdAt.slice(0, 10),
        completedAt: m.status === "done" ? m.dueDate : null,
        assigneeAgentId: m.assigneeAgentId,
        assigneeAgent: m.assigneeAgentId ? agentMap.get(m.assigneeAgentId) ?? null : null,
        objectifId: m.objectifId,
        objectifTitle: m.objectifId ? objectifMap.get(m.objectifId) ?? null : null,
        projectId: m.projectId,
        projectTitle: m.projectId ? projectMap.get(m.projectId) ?? null : null,
        parentId: m.parentId,
        dependencies: [],
      }));
    },
  });
}

export function MissionTimelinePage() {
  const { data: fetchedMissions = [] } = useTimelineMissions();
  const [localOverrides, setLocalOverrides] = useState<Map<string, { startDate: string; dueDate: string }>>(new Map());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const missions = useMemo(() => fetchedMissions.map((m) => {
    const override = localOverrides.get(m.id);
    return override ? { ...m, ...override } : m;
  }), [fetchedMissions, localOverrides]);

  const handleDateChange = useCallback((id: string, startDate: string, dueDate: string) => {
    setLocalOverrides((prev) => new Map(prev).set(id, { startDate, dueDate }));
  }, []);

  const selected = missions.find((m) => m.id === selectedId);

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-[var(--color-bg-elevated)] border-b border-[var(--color-border)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center gap-4">
          <Link
            to="/"
            className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors text-sm"
          >
            Orchestrix
          </Link>
          <svg
            width={16}
            height={16}
            viewBox="0 0 16 16"
            fill="none"
            className="text-[var(--color-text-disabled)]"
          >
            <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
          </svg>
          <h1 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Timeline des missions
          </h1>
          <span className="text-xs text-[var(--color-text-tertiary)]">
            {missions.length} missions
          </span>
        </div>
      </header>

      {/* Content */}
      <motion.div
        className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6"
        {...pageTransition}
      >
        <div style={{ height: "calc(100vh - 140px)" }}>
          <GanttTimeline
            missions={missions}
            onMissionSelect={setSelectedId}
            onDateChange={handleDateChange}
          />
        </div>

        {/* Selected mission detail panel */}
        {selected && (
          <motion.div
            className="fixed bottom-4 right-4 w-80 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-lg p-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[var(--color-text-tertiary)]">
                {selected.identifier}
              </span>
              <button
                onClick={() => setSelectedId(null)}
                className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                <svg width={14} height={14} viewBox="0 0 14 14" fill="none">
                  <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">
              {selected.title}
            </h3>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--color-text-tertiary)]">Statut</span>
                <span className="capitalize text-[var(--color-text-primary)]">{selected.status.replace("_", " ")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-tertiary)]">Priorite</span>
                <span className="capitalize text-[var(--color-text-primary)]">{selected.priority}</span>
              </div>
              {selected.assigneeAgent && (
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Assigne a</span>
                  <span className="text-[var(--color-text-primary)]">{selected.assigneeAgent.name}</span>
                </div>
              )}
              {selected.startDate && (
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Debut</span>
                  <span className="text-[var(--color-text-primary)]">{selected.startDate}</span>
                </div>
              )}
              {selected.dueDate && (
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Echeance</span>
                  <span className="text-[var(--color-text-primary)]">{selected.dueDate}</span>
                </div>
              )}
              {selected.dependencies.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Dependances</span>
                  <span className="text-[var(--color-text-primary)]">{selected.dependencies.length}</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
