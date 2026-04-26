import { useState, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Badge,
  Card,
  Button,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, fadeIn, listStagger, cardHover } from "@orchestrix/ui";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RTooltip,
} from "recharts";
import {
  MISSION_STATUS_COLORS,
  MISSION_STATUS_LABELS,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  ROLE_COLORS,
  ROLE_LABELS,
  AGENT_STATUS_COLORS,
} from "@orchestrix/shared";
import { useWorkflowFlow } from "./use-workflow-flow.js";
import type { WorkflowAgent, WorkflowMission } from "./types.js";

type ViewMode = "hierarchy" | "swimlane";

const STATUS_COLORS = MISSION_STATUS_COLORS as Record<string, string>;
const STATUS_LABELS = MISSION_STATUS_LABELS as Record<string, string>;

interface HierarchyNode {
  agent: WorkflowAgent;
  children: HierarchyNode[];
  missions: WorkflowMission[];
  depth: number;
}

function buildHierarchy(agents: WorkflowAgent[], missions: WorkflowMission[]): HierarchyNode[] {
  const missionsByAgent = new Map<string, WorkflowMission[]>();
  for (const m of missions) {
    if (m.assigneeAgentId) {
      const arr = missionsByAgent.get(m.assigneeAgentId) ?? [];
      arr.push(m);
      missionsByAgent.set(m.assigneeAgentId, arr);
    }
  }

  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const childrenMap = new Map<string | null, WorkflowAgent[]>();
  for (const a of agents) {
    const key = a.reportsTo;
    const arr = childrenMap.get(key) ?? [];
    arr.push(a);
    childrenMap.set(key, arr);
  }

  function build(agent: WorkflowAgent, depth: number): HierarchyNode {
    const children = (childrenMap.get(agent.id) ?? [])
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => build(c, depth + 1));
    return {
      agent,
      children,
      missions: missionsByAgent.get(agent.id) ?? [],
      depth,
    };
  }

  const roots = agents.filter((a) => !a.reportsTo || !agentMap.has(a.reportsTo));
  return roots.map((r) => build(r, 0));
}

function WorkloadBar({ workload, capacity }: { workload: number; capacity: number }) {
  const pct = capacity > 0 ? Math.min((workload / capacity) * 100, 100) : 0;
  const color = pct > 90 ? "#ef4444" : pct > 70 ? "#f59e0b" : "#22c55e";
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-16 h-1.5 rounded-full bg-[var(--color-bg-tertiary)] overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>
      <span className="text-[10px] text-[var(--color-text-tertiary)] tabular-nums">
        {workload}/{capacity}
      </span>
    </div>
  );
}

function MissionChip({
  mission,
  onClick,
}: {
  mission: WorkflowMission;
  onClick: (m: WorkflowMission) => void;
}) {
  return (
    <button
      onClick={() => onClick(mission)}
      className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] transition-colors text-left max-w-[200px]"
    >
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{ backgroundColor: STATUS_COLORS[mission.status] ?? "#6b7280" }}
      />
      <span className="truncate text-[var(--color-text-primary)]">{mission.identifier}</span>
    </button>
  );
}

function AgentNode({
  node,
  onSelectMission,
  onSelectAgent,
  selectedAgentId,
  isAnimated,
}: {
  node: HierarchyNode;
  onSelectMission: (m: WorkflowMission) => void;
  onSelectAgent: (a: WorkflowAgent) => void;
  selectedAgentId: string | null;
  isAnimated: boolean;
}) {
  const { agent, children, missions } = node;
  const isSelected = selectedAgentId === agent.id;

  return (
    <motion.div
      className="relative"
      variants={isAnimated ? listStagger.item : undefined}
    >
      <div className="flex items-start gap-3">
        {/* Connector line */}
        {node.depth > 0 && (
          <div className="flex items-center pt-5">
            <div className="w-6 h-px bg-[var(--color-border)]" />
          </div>
        )}

        <div className="flex-1">
          {/* Agent card */}
          <motion.div
            onClick={() => onSelectAgent(agent)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
              isSelected
                ? "bg-[var(--color-border-focus)]/10 border-[var(--color-border-focus)]"
                : "bg-[var(--color-bg-elevated)] border-[var(--color-border)] hover:border-[var(--color-border-hover)]"
            }`}
            {...cardHover}
          >
            {/* Role badge */}
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
              style={{ backgroundColor: ROLE_COLORS[agent.role] ?? "#6b7280" }}
            >
              {ROLE_LABELS[agent.role] ?? agent.role.slice(0, 2).toUpperCase()}
            </span>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                  {agent.name}
                </span>
                <span className="relative flex h-2 w-2">
                  {agent.status === "running" && (
                    <span
                      className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping"
                      style={{ backgroundColor: AGENT_STATUS_COLORS[agent.status] }}
                    />
                  )}
                  <span
                    className="relative inline-flex rounded-full h-2 w-2"
                    style={{ backgroundColor: AGENT_STATUS_COLORS[agent.status] ?? "#6b7280" }}
                  />
                </span>
              </div>
              <p className="text-[11px] text-[var(--color-text-tertiary)]">{agent.title}</p>
            </div>

            <div className="flex flex-col items-end gap-1">
              <Badge variant="secondary" className="text-[10px]">
                {agent.department}
              </Badge>
              <WorkloadBar workload={agent.workload} capacity={agent.capacity} />
            </div>
          </motion.div>

          {/* Mission chips */}
          {missions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5 ml-11">
              {missions.map((m) => (
                <MissionChip key={m.id} mission={m} onClick={onSelectMission} />
              ))}
            </div>
          )}

          {/* Children */}
          {children.length > 0 && (
            <div className="ml-8 mt-2 space-y-2 border-l border-[var(--color-border)] pl-4">
              {children.map((child) => (
                <AgentNode
                  key={child.agent.id}
                  node={child}
                  onSelectMission={onSelectMission}
                  onSelectAgent={onSelectAgent}
                  selectedAgentId={selectedAgentId}
                  isAnimated={false}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function MissionDetailPanel({
  mission,
  agents,
  onClose,
}: {
  mission: WorkflowMission;
  agents: WorkflowAgent[];
  onClose: () => void;
}) {
  const assignee = agents.find((a) => a.id === mission.assigneeAgentId);

  return (
    <motion.div
      initial={{ x: 320, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 320, opacity: 0 }}
      transition={{ type: "spring", damping: 25, stiffness: 300 }}
      className="fixed right-0 top-0 bottom-0 w-80 bg-[var(--color-bg-elevated)] border-l border-[var(--color-border)] z-30 overflow-y-auto shadow-xl"
    >
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-[var(--color-text-tertiary)]">
            {mission.identifier}
          </span>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Fermer
          </Button>
        </div>

        <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
          {mission.title}
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--color-text-secondary)]">Statut</span>
            <Badge
              status={
                mission.status === "done"
                  ? "done"
                  : mission.status === "in_progress"
                    ? "inProgress"
                    : mission.status === "blocked"
                      ? "blocked"
                      : mission.status === "in_review"
                        ? "inProgress"
                        : "todo"
              }
            >
              {STATUS_LABELS[mission.status] ?? mission.status}
            </Badge>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--color-text-secondary)]">Priorité</span>
            <span
              className="text-xs font-medium px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: `${PRIORITY_COLORS[mission.priority] ?? "#6b7280"}20`,
                color: PRIORITY_COLORS[mission.priority] ?? "#6b7280",
              }}
            >
              {PRIORITY_LABELS[mission.priority] ?? mission.priority}
            </span>
          </div>

          {assignee && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--color-text-secondary)]">Assigné à</span>
              <div className="flex items-center gap-1.5">
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[8px] font-bold"
                  style={{ backgroundColor: ROLE_COLORS[assignee.role] ?? "#6b7280" }}
                >
                  {ROLE_LABELS[assignee.role]?.slice(0, 1) ?? "?"}
                </span>
                <span className="text-xs text-[var(--color-text-primary)]">{assignee.name}</span>
              </div>
            </div>
          )}

          {mission.dueDate && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--color-text-secondary)]">Échéance</span>
              <span className="text-xs text-[var(--color-text-primary)]">
                {new Date(mission.dueDate).toLocaleDateString("fr-FR", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>
          )}

          {mission.createdAt && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--color-text-secondary)]">Créée le</span>
              <span className="text-xs text-[var(--color-text-primary)]">
                {new Date(mission.createdAt).toLocaleDateString("fr-FR", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function SwimlaneView({
  agents,
  missions,
  onSelectMission,
}: {
  agents: WorkflowAgent[];
  missions: WorkflowMission[];
  onSelectMission: (m: WorkflowMission) => void;
}) {
  const departments = useMemo(() => {
    const deptMap = new Map<string, { agents: WorkflowAgent[]; missions: WorkflowMission[] }>();
    for (const a of agents) {
      const dept = deptMap.get(a.department) ?? { agents: [], missions: [] };
      dept.agents.push(a);
      deptMap.set(a.department, dept);
    }
    for (const m of missions) {
      if (!m.assigneeAgentId) continue;
      const agent = agents.find((a) => a.id === m.assigneeAgentId);
      if (!agent) continue;
      const dept = deptMap.get(agent.department);
      if (dept) dept.missions.push(m);
    }
    return Array.from(deptMap.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [agents, missions]);

  const statuses = ["todo", "in_progress", "in_review", "done", "blocked"];

  return (
    <motion.div {...fadeIn} className="space-y-4 overflow-x-auto">
      {departments.map(([dept, data]) => (
        <Card
          key={dept}
          className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] overflow-hidden"
        >
          <div className="px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-bg-tertiary)]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">{dept}</h3>
              <div className="flex items-center gap-1">
                <span className="text-xs text-[var(--color-text-tertiary)]">
                  {data.agents.length} agents
                </span>
                <span className="text-xs text-[var(--color-text-tertiary)]">·</span>
                <span className="text-xs text-[var(--color-text-tertiary)]">
                  {data.missions.length} missions
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 divide-x divide-[var(--color-border)] min-h-[100px]">
            {statuses.map((status) => {
              const statusMissions = data.missions.filter((m) => m.status === status);
              return (
                <div key={status} className="p-2">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: STATUS_COLORS[status] }}
                    />
                    <span className="text-[10px] font-medium text-[var(--color-text-tertiary)] uppercase">
                      {STATUS_LABELS[status]}
                    </span>
                    {statusMissions.length > 0 && (
                      <span className="text-[10px] text-[var(--color-text-tertiary)]">
                        {statusMissions.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {statusMissions.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => onSelectMission(m)}
                        className="w-full text-left p-1.5 rounded text-xs bg-[var(--color-bg-secondary)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] transition-colors"
                      >
                        <p className="font-medium text-[var(--color-text-primary)] truncate">
                          {m.title}
                        </p>
                        <p className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">
                          {m.identifier}
                          {m.assigneeAgentId && (
                            <>
                              {" · "}
                              {agents.find((a) => a.id === m.assigneeAgentId)?.name ?? "?"}
                            </>
                          )}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
    </motion.div>
  );
}

export function WorkflowPage() {
  const { data, allData, loading, filters, updateFilter, resetFilters } = useWorkflowFlow();
  const [viewMode, setViewMode] = useState<ViewMode>("hierarchy");
  const [selectedMission, setSelectedMission] = useState<WorkflowMission | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const hierarchy = useMemo(() => {
    if (!data) return [];
    return buildHierarchy(data.agents, data.missions);
  }, [data]);

  const statusDistribution = useMemo(() => {
    if (!data) return [];
    const counts = new Map<string, number>();
    for (const m of data.missions) {
      counts.set(m.status, (counts.get(m.status) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([status, count]) => ({
        status,
        label: STATUS_LABELS[status] ?? status,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [data]);

  const workloadByAgent = useMemo(() => {
    if (!data) return [];
    return data.agents
      .filter((a) => a.workload > 0 || a.capacity > 0)
      .map((a) => ({
        name: a.name.length > 12 ? a.name.slice(0, 12) + "…" : a.name,
        charge: a.workload,
        capacite: a.capacity,
        role: a.role,
      }))
      .sort((a, b) => b.charge / Math.max(b.capacite, 1) - a.charge / Math.max(a.capacite, 1));
  }, [data]);

  const handleSelectMission = useCallback((m: WorkflowMission) => {
    setSelectedMission(m);
  }, []);

  const handleSelectAgent = useCallback((a: WorkflowAgent) => {
    setSelectedAgentId((prev) => (prev === a.id ? null : a.id));
  }, []);

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <motion.div {...fadeIn} className="text-[var(--color-text-secondary)]">
          Chargement du workflow...
        </motion.div>
      </div>
    );
  }

  const activeFilters = [filters.projectId, filters.agentId, filters.status, filters.search].filter(
    Boolean,
  ).length;

  return (
    <TooltipProvider>
      <motion.div className="min-h-screen bg-[var(--color-bg-primary)]" {...pageTransition}>
        {/* Header */}
        <header className="sticky top-0 z-20 bg-[var(--color-bg-primary)] border-b border-[var(--color-border)] px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
                Flow de Travail
              </h1>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                Visualisation CEO → IC · {data.agents.length} agents · {data.missions.length}{" "}
                missions
              </p>
            </div>
            <div className="flex items-center gap-2">
              {/* View mode toggle */}
              <div className="flex gap-1 bg-[var(--color-bg-tertiary)] rounded-lg p-1">
                <button
                  onClick={() => setViewMode("hierarchy")}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    viewMode === "hierarchy"
                      ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  Hiérarchie
                </button>
                <button
                  onClick={() => setViewMode("swimlane")}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    viewMode === "swimlane"
                      ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  Swimlanes
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          {/* Filters */}
          <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter("search", e.target.value)}
                placeholder="Rechercher une mission..."
                className="px-3 py-1.5 rounded-md text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:border-[var(--color-border-focus)] w-56"
              />

              <select
                value={filters.projectId ?? ""}
                onChange={(e) => updateFilter("projectId", e.target.value || null)}
                className="px-3 py-1.5 rounded-md text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-border-focus)]"
              >
                <option value="">Tous les projets</option>
                {allData?.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={filters.agentId ?? ""}
                onChange={(e) => updateFilter("agentId", e.target.value || null)}
                className="px-3 py-1.5 rounded-md text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-border-focus)]"
              >
                <option value="">Tous les agents</option>
                {allData?.agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>

              <select
                value={filters.status ?? ""}
                onChange={(e) => updateFilter("status", e.target.value || null)}
                className="px-3 py-1.5 rounded-md text-sm bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-border-focus)]"
              >
                <option value="">Tous les statuts</option>
                {Object.entries(STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              {activeFilters > 0 && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Réinitialiser ({activeFilters})
                </Button>
              )}
            </div>
          </Card>

          {/* KPI summary row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {statusDistribution.slice(0, 4).map((s, i) => (
              <motion.div
                key={s.status}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
              >
                <Card className="p-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: STATUS_COLORS[s.status] }}
                    />
                    <span className="text-xs text-[var(--color-text-secondary)]">{s.label}</span>
                  </div>
                  <p
                    className="text-xl font-bold mt-1 tabular-nums"
                    style={{ color: STATUS_COLORS[s.status] }}
                  >
                    {s.count}
                  </p>
                </Card>
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main view */}
            <div className="lg:col-span-2">
              <AnimatePresence mode="wait">
                {viewMode === "hierarchy" ? (
                  <motion.div key="hierarchy" {...fadeIn}>
                    <motion.div
                      className="space-y-3"
                      variants={listStagger.container}
                      initial="hidden"
                      animate="visible"
                    >
                      {hierarchy.map((node) => (
                        <AgentNode
                          key={node.agent.id}
                          node={node}
                          onSelectMission={handleSelectMission}
                          onSelectAgent={handleSelectAgent}
                          selectedAgentId={selectedAgentId}
                          isAnimated={true}
                        />
                      ))}
                    </motion.div>
                  </motion.div>
                ) : (
                  <SwimlaneView
                    key="swimlane"
                    agents={data.agents}
                    missions={data.missions}
                    onSelectMission={handleSelectMission}
                  />
                )}
              </AnimatePresence>
            </div>

            {/* Sidebar: workload chart */}
            <div className="space-y-4">
              <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
                  Charge de travail par agent
                </p>
                <ResponsiveContainer width="100%" height={Math.max(workloadByAgent.length * 36, 120)}>
                  <BarChart data={workloadByAgent} layout="vertical" margin={{ left: 0, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={90}
                      tick={{ fontSize: 10, fill: "var(--color-text-secondary)" }}
                    />
                    <RTooltip
                      contentStyle={{
                        backgroundColor: "var(--color-bg-elevated)",
                        border: "1px solid var(--color-border)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="charge" name="Charge" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={14} />
                    <Bar dataKey="capacite" name="Capacité" fill="#e5e7eb" radius={[0, 4, 4, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              {/* Bottleneck indicators */}
              <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
                  Indicateurs
                </p>
                <div className="space-y-2">
                  {data.agents
                    .filter((a) => a.capacity > 0 && a.workload / a.capacity >= 0.9)
                    .map((a) => (
                      <div key={a.id} className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
                        <span className="text-xs text-[var(--color-text-primary)] flex-1 truncate">
                          {a.name}
                        </span>
                        <span className="text-[10px] text-red-500 font-medium">Surchargé</span>
                      </div>
                    ))}
                  {data.agents
                    .filter((a) => a.status === "idle")
                    .map((a) => (
                      <div key={a.id} className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-gray-400 flex-shrink-0" />
                        <span className="text-xs text-[var(--color-text-primary)] flex-1 truncate">
                          {a.name}
                        </span>
                        <span className="text-[10px] text-gray-500 font-medium">Inactif</span>
                      </div>
                    ))}
                  {data.missions
                    .filter((m) => m.status === "blocked")
                    .map((m) => (
                      <div key={m.id} className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
                        <span className="text-xs text-[var(--color-text-primary)] flex-1 truncate">
                          {m.identifier}: {m.title}
                        </span>
                        <span className="text-[10px] text-red-500 font-medium">Bloqué</span>
                      </div>
                    ))}
                  {data.agents.filter(
                    (a) =>
                      (a.capacity > 0 && a.workload / a.capacity >= 0.9) || a.status === "idle",
                  ).length === 0 &&
                    data.missions.filter((m) => m.status === "blocked").length === 0 && (
                      <p className="text-xs text-[var(--color-text-tertiary)]">
                        Aucun bottleneck détecté
                      </p>
                    )}
                </div>
              </Card>
            </div>
          </div>
        </main>

        {/* Mission detail panel */}
        <AnimatePresence>
          {selectedMission && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.3 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black z-20"
                onClick={() => setSelectedMission(null)}
              />
              <MissionDetailPanel
                mission={selectedMission}
                agents={data.agents}
                onClose={() => setSelectedMission(null)}
              />
            </>
          )}
        </AnimatePresence>
      </motion.div>
    </TooltipProvider>
  );
}
