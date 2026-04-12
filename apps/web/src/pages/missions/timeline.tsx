import { useState, useCallback } from "react";
import { Link } from "react-router";
import { motion } from "framer-motion";
import { GanttTimeline } from "@orchestrix/ui/gantt-timeline";
import type { GanttMission } from "@orchestrix/shared";
import { pageTransition } from "@orchestrix/ui/animations";

const today = new Date();
function daysFromNow(n: number): string {
  const d = new Date(today);
  d.setDate(d.getDate() + n);
  const iso = d.toISOString();
  return iso.slice(0, iso.indexOf("T"));
}

const MOCK_MISSIONS: GanttMission[] = [
  {
    id: "m1",
    identifier: "ORC-101",
    title: "Definir architecture microservices",
    status: "done",
    priority: "critical",
    startDate: daysFromNow(-14),
    dueDate: daysFromNow(-7),
    completedAt: daysFromNow(-7),
    assigneeAgentId: "a1",
    assigneeAgent: { id: "a1", name: "Architecte IA", icon: null },
    objectifId: "o1",
    objectifTitle: "Infrastructure v2",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [],
  },
  {
    id: "m2",
    identifier: "ORC-102",
    title: "Setup CI/CD pipeline",
    status: "done",
    priority: "high",
    startDate: daysFromNow(-14),
    dueDate: daysFromNow(-5),
    completedAt: daysFromNow(-5),
    assigneeAgentId: "a2",
    assigneeAgent: { id: "a2", name: "DevOps Agent", icon: null },
    objectifId: "o1",
    objectifTitle: "Infrastructure v2",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [],
  },
  {
    id: "m3",
    identifier: "ORC-103",
    title: "Implementer API missions",
    status: "in_progress",
    priority: "critical",
    startDate: daysFromNow(-5),
    dueDate: daysFromNow(3),
    completedAt: null,
    assigneeAgentId: "a3",
    assigneeAgent: { id: "a3", name: "Backend Lead", icon: null },
    objectifId: "o2",
    objectifTitle: "Sprint 2 - Missions",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [{ id: "d1", missionId: "m3", dependsOnId: "m1", type: "finish_to_start" }],
  },
  {
    id: "m4",
    identifier: "ORC-104",
    title: "Design systeme de dependances",
    status: "in_progress",
    priority: "high",
    startDate: daysFromNow(-3),
    dueDate: daysFromNow(2),
    completedAt: null,
    assigneeAgentId: "a1",
    assigneeAgent: { id: "a1", name: "Architecte IA", icon: null },
    objectifId: "o2",
    objectifTitle: "Sprint 2 - Missions",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [{ id: "d2", missionId: "m4", dependsOnId: "m1", type: "finish_to_start" }],
  },
  {
    id: "m5",
    identifier: "ORC-105",
    title: "Timeline Gantt UI",
    status: "in_progress",
    priority: "critical",
    startDate: daysFromNow(-1),
    dueDate: daysFromNow(5),
    completedAt: null,
    assigneeAgentId: "a4",
    assigneeAgent: { id: "a4", name: "Frontend Lead", icon: null },
    objectifId: "o2",
    objectifTitle: "Sprint 2 - Missions",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [
      { id: "d3", missionId: "m5", dependsOnId: "m3", type: "finish_to_start" },
      { id: "d4", missionId: "m5", dependsOnId: "m4", type: "finish_to_start" },
    ],
  },
  {
    id: "m6",
    identifier: "ORC-106",
    title: "Tests integration API",
    status: "todo",
    priority: "high",
    startDate: daysFromNow(3),
    dueDate: daysFromNow(7),
    completedAt: null,
    assigneeAgentId: "a5",
    assigneeAgent: { id: "a5", name: "QA Agent", icon: null },
    objectifId: "o2",
    objectifTitle: "Sprint 2 - Missions",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [{ id: "d5", missionId: "m6", dependsOnId: "m3", type: "finish_to_start" }],
  },
  {
    id: "m7",
    identifier: "ORC-107",
    title: "Dashboard metriques agents",
    status: "todo",
    priority: "medium",
    startDate: daysFromNow(5),
    dueDate: daysFromNow(12),
    completedAt: null,
    assigneeAgentId: "a4",
    assigneeAgent: { id: "a4", name: "Frontend Lead", icon: null },
    objectifId: "o3",
    objectifTitle: "Observabilite",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [{ id: "d6", missionId: "m7", dependsOnId: "m5", type: "finish_to_start" }],
  },
  {
    id: "m8",
    identifier: "ORC-108",
    title: "Documentation API publique",
    status: "backlog",
    priority: "medium",
    startDate: daysFromNow(7),
    dueDate: daysFromNow(14),
    completedAt: null,
    assigneeAgentId: "a3",
    assigneeAgent: { id: "a3", name: "Backend Lead", icon: null },
    objectifId: "o3",
    objectifTitle: "Observabilite",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [{ id: "d7", missionId: "m8", dependsOnId: "m6", type: "finish_to_start" }],
  },
  {
    id: "m9",
    identifier: "ORC-109",
    title: "Systeme de notifications",
    status: "todo",
    priority: "low",
    startDate: daysFromNow(8),
    dueDate: daysFromNow(15),
    completedAt: null,
    assigneeAgentId: "a2",
    assigneeAgent: { id: "a2", name: "DevOps Agent", icon: null },
    objectifId: "o1",
    objectifTitle: "Infrastructure v2",
    projectId: "p2",
    projectTitle: "Orchestrix Infra",
    parentId: null,
    dependencies: [{ id: "d8", missionId: "m9", dependsOnId: "m2", type: "finish_to_start" }],
  },
  {
    id: "m10",
    identifier: "ORC-110",
    title: "Release v2.0",
    status: "backlog",
    priority: "critical",
    startDate: daysFromNow(14),
    dueDate: daysFromNow(16),
    completedAt: null,
    assigneeAgentId: null,
    assigneeAgent: null,
    objectifId: "o2",
    objectifTitle: "Sprint 2 - Missions",
    projectId: "p1",
    projectTitle: "Orchestrix Core",
    parentId: null,
    dependencies: [
      { id: "d9", missionId: "m10", dependsOnId: "m7", type: "finish_to_start" },
      { id: "d10", missionId: "m10", dependsOnId: "m8", type: "finish_to_start" },
    ],
  },
];

export function MissionTimelinePage() {
  const [missions, setMissions] = useState<GanttMission[]>(MOCK_MISSIONS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleDateChange = useCallback((id: string, startDate: string, dueDate: string) => {
    setMissions((prev) =>
      prev.map((m) => (m.id === id ? { ...m, startDate, dueDate } : m))
    );
  }, []);

  const selected = missions.find((m) => m.id === selectedId);

  return (
    <div className="min-h-screen bg-[var(--color-bg-secondary)]">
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
