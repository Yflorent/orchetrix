import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Badge,
  Card,
  Button,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, fadeIn, listStagger, cardHover } from "@orchestrix/ui";
import { useSimulationConsole } from "./use-simulation-console.js";
import type {
  TimelineEvent,
  SimulationLogEntry,
  DiffEntry,
  DiffLine,
  SimulationAgent,
  SimulationMission,
  LogLevel,
} from "./types.js";

type TabKey = "timeline" | "diff" | "logs" | "snapshot";

const TAB_LABELS: Record<TabKey, string> = {
  timeline: "Timeline",
  diff: "Diff",
  logs: "Logs",
  snapshot: "Snapshot",
};

const STATUS_COLORS: Record<string, string> = {
  idle: "#6b7280",
  running: "#6366f1",
  paused: "#f59e0b",
  completed: "#22c55e",
  error: "#ef4444",
};

const STATUS_LABELS: Record<string, string> = {
  idle: "Prêt",
  running: "En cours",
  paused: "En pause",
  completed: "Terminé",
  error: "Erreur",
};

const LOG_LEVEL_COLORS: Record<LogLevel, string> = {
  info: "#6366f1",
  warn: "#f59e0b",
  error: "#ef4444",
  debug: "#6b7280",
  system: "#06b6d4",
};

const EVENT_TYPE_ICONS: Record<string, string> = {
  checkout: "📋",
  status_change: "🔄",
  comment: "💬",
  delegation: "📤",
  pulse_start: "⚡",
  pulse_end: "✅",
  error: "❌",
};

const MISSION_STATUS_COLORS: Record<string, string> = {
  todo: "#a78bfa",
  in_progress: "#6366f1",
  in_review: "#06b6d4",
  done: "#22c55e",
  blocked: "#ef4444",
  cancelled: "#6b7280",
};

export function SimulationConsolePage() {
  const {
    data,
    loading,
    playback,
    visibleStep,
    totalSteps,
    speed,
    setSpeed,
    simulationStatus,
    visibleTimeline,
    filteredLogs,
    currentSnapshot,
    filters,
    updateFilter,
    resetFilters,
    play,
    pause,
    step,
    stepBack,
    reset,
    jumpTo,
    launchDryRun,
  } = useSimulationConsole();

  const [activeTab, setActiveTab] = useState<TabKey>("timeline");
  const [diffExpanded, setDiffExpanded] = useState<Set<string>>(new Set());

  const toggleDiffFile = (file: string) => {
    setDiffExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(file)) next.delete(file);
      else next.add(file);
      return next;
    });
  };

  const uniqueAgents = useMemo(() => data?.agents ?? [], [data]);
  const uniqueMissions = useMemo(() => data?.missions ?? [], [data]);

  if (loading) {
    return (
      <motion.div {...fadeIn} className="flex items-center justify-center min-h-screen">
        <div className="text-[var(--color-text-tertiary)]">Chargement de la simulation...</div>
      </motion.div>
    );
  }

  if (!data) {
    return (
      <motion.div {...fadeIn} className="flex items-center justify-center min-h-screen">
        <div className="text-[var(--color-text-tertiary)]">Aucune simulation disponible</div>
      </motion.div>
    );
  }

  const progressPercent = totalSteps > 0 ? Math.round((visibleStep / totalSteps) * 100) : 0;

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">
              Console de Simulation
            </h1>
            <p className="text-sm text-[var(--color-text-tertiary)] mt-1">{data.name}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge
              style={{ backgroundColor: `${STATUS_COLORS[simulationStatus]}20`, color: STATUS_COLORS[simulationStatus] }}
            >
              {STATUS_LABELS[simulationStatus]}
            </Badge>
            <Button
              onClick={launchDryRun}
              className="bg-[var(--color-accent)] text-white hover:opacity-90 px-4 py-2 rounded-lg text-sm font-medium"
            >
              Lancer Dry-Run
            </Button>
          </div>
        </div>

        {/* Playback Controls */}
        <Card className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-4">
          <div className="flex items-center gap-4">
            {/* Transport buttons */}
            <div className="flex items-center gap-1">
              <button
                onClick={reset}
                className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors"
                title="Rembobiner"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M2 3h2v10H2V3zm4 5l8-5v10L6 8z" />
                </svg>
              </button>
              <button
                onClick={stepBack}
                className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors"
                title="Étape précédente"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M10 3L2 8l8 5V3z" />
                </svg>
              </button>
              {playback === "play" ? (
                <button
                  onClick={pause}
                  className="p-2.5 rounded-lg bg-[var(--color-accent)] text-white transition-colors"
                  title="Pause"
                >
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M4 2h3v12H4V2zm5 0h3v12H9V2z" />
                  </svg>
                </button>
              ) : (
                <button
                  onClick={play}
                  className="p-2.5 rounded-lg bg-[var(--color-accent)] text-white transition-colors"
                  title="Lecture"
                >
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M4 2l10 6-10 6V2z" />
                  </svg>
                </button>
              )}
              <button
                onClick={step}
                className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors"
                title="Étape suivante"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M6 3l8 5-8 5V3z" />
                </svg>
              </button>
            </div>

            {/* Progress bar */}
            <div className="flex-1 flex items-center gap-3">
              <span className="text-xs text-[var(--color-text-tertiary)] font-mono w-16 text-right">
                {visibleStep}/{totalSteps}
              </span>
              <div
                className="flex-1 h-2 bg-[var(--color-bg-tertiary)] rounded-full cursor-pointer relative"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = (e.clientX - rect.left) / rect.width;
                  jumpTo(Math.round(ratio * totalSteps));
                }}
              >
                <motion.div
                  className="h-full rounded-full bg-[var(--color-accent)]"
                  initial={false}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.3 }}
                />
                {data.timeline.map((evt, i) => (
                  evt.type === "error" && i < visibleStep ? (
                    <div
                      key={evt.id}
                      className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500"
                      style={{ left: `${((i + 1) / totalSteps) * 100}%` }}
                      title={evt.detail}
                    />
                  ) : null
                ))}
              </div>
              <span className="text-xs text-[var(--color-text-tertiary)]">
                {progressPercent}%
              </span>
            </div>

            {/* Speed control */}
            <div className="flex items-center gap-2 border-l border-[var(--color-border)] pl-4">
              <span className="text-xs text-[var(--color-text-tertiary)]">Vitesse</span>
              {[0.5, 1, 2, 4].map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className={`px-2 py-1 rounded text-xs font-mono transition-colors ${
                    speed === s
                      ? "bg-[var(--color-accent)] text-white"
                      : "text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-tertiary)]"
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-[var(--color-border)]">
          {(Object.keys(TAB_LABELS) as TabKey[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                activeTab === tab
                  ? "border-[var(--color-accent)] text-[var(--color-accent)]"
                  : "border-transparent text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]"
              }`}
            >
              {TAB_LABELS[tab]}
              {tab === "logs" && filteredLogs.length > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] text-xs">
                  {filteredLogs.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <AnimatePresence mode="wait">
          {activeTab === "timeline" && (
            <motion.div key="timeline" {...fadeIn} className="space-y-4">
              <TimelineView events={visibleTimeline} />
            </motion.div>
          )}

          {activeTab === "diff" && (
            <motion.div key="diff" {...fadeIn} className="space-y-3">
              <DiffView entries={data.diff} expanded={diffExpanded} onToggle={toggleDiffFile} />
            </motion.div>
          )}

          {activeTab === "logs" && (
            <motion.div key="logs" {...fadeIn} className="space-y-4">
              <LogFilters
                filters={filters}
                agents={uniqueAgents}
                missions={uniqueMissions}
                updateFilter={updateFilter}
                resetFilters={resetFilters}
              />
              <LogView logs={filteredLogs} />
            </motion.div>
          )}

          {activeTab === "snapshot" && (
            <motion.div key="snapshot" {...fadeIn} className="space-y-4">
              <SnapshotView
                before={data.snapshot.before}
                current={currentSnapshot}
                after={data.snapshot.after}
                progress={progressPercent}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </TooltipProvider>
  );
}

function TimelineView({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <Card className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-8 text-center">
        <p className="text-[var(--color-text-tertiary)]">
          Appuyez sur ▶ pour démarrer la timeline
        </p>
      </Card>
    );
  }

  return (
    <div className="relative pl-8">
      <div className="absolute left-3 top-0 bottom-0 w-0.5 bg-[var(--color-border)]" />
      <motion.div variants={listStagger.container} initial="hidden" animate="show" className="space-y-3">
        {events.map((event) => (
          <motion.div
            key={event.id}
            variants={listStagger.item}
            className="relative"
          >
            <div
              className="absolute -left-5 top-3 w-3 h-3 rounded-full border-2 border-[var(--color-bg-primary)]"
              style={{ backgroundColor: event.type === "error" ? "#ef4444" : "#6366f1" }}
            />
            <Card
              className={`bg-[var(--color-bg-primary)] border rounded-xl p-4 ml-2 transition-colors ${
                event.type === "error"
                  ? "border-red-500/30 bg-red-500/5"
                  : "border-[var(--color-border)]"
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-base">{EVENT_TYPE_ICONS[event.type] ?? "📌"}</span>
                  <span className="font-medium text-sm text-[var(--color-text-primary)]">
                    {event.label}
                  </span>
                  {event.missionIdentifier && (
                    <Badge className="bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] text-xs">
                      {event.missionIdentifier}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--color-text-tertiary)]">
                  {event.durationMs != null && (
                    <span className="font-mono">{formatDuration(event.durationMs)}</span>
                  )}
                  <span className="font-mono">{formatTime(event.timestamp)}</span>
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-xs text-[var(--color-accent)]">{event.agentName}</span>
                <span className="text-xs text-[var(--color-text-tertiary)]">{event.detail}</span>
              </div>
            </Card>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}

function DiffView({
  entries,
  expanded,
  onToggle,
}: {
  entries: DiffEntry[];
  expanded: Set<string>;
  onToggle: (file: string) => void;
}) {
  return (
    <div className="space-y-3">
      {entries.map((entry) => (
        <Card
          key={entry.file}
          className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl overflow-hidden"
        >
          <button
            onClick={() => onToggle(entry.file)}
            className="w-full flex items-center justify-between p-4 hover:bg-[var(--color-bg-tertiary)] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-sm text-[var(--color-text-primary)]">
                {entry.file}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-green-500">+{entry.additions}</span>
              <span className="text-red-500">-{entry.deletions}</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="currentColor"
                className={`text-[var(--color-text-tertiary)] transition-transform ${expanded.has(entry.file) ? "rotate-180" : ""}`}
              >
                <path d="M2 4l4 4 4-4H2z" />
              </svg>
            </div>
          </button>
          <AnimatePresence>
            {expanded.has(entry.file) && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="border-t border-[var(--color-border)]">
                  {entry.hunks.map((hunk, hi) => (
                    <div key={hi}>
                      <div className="px-4 py-1.5 bg-[var(--color-bg-tertiary)] text-xs font-mono text-[var(--color-text-tertiary)]">
                        {hunk.header}
                      </div>
                      <div className="font-mono text-xs">
                        {hunk.lines.map((line, li) => (
                          <DiffLineRow key={li} line={line} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      ))}
      <div className="flex items-center gap-4 text-sm text-[var(--color-text-tertiary)] pl-2">
        <span>
          {entries.length} fichier{entries.length !== 1 ? "s" : ""} modifié{entries.length !== 1 ? "s" : ""}
        </span>
        <span className="text-green-500 font-mono">
          +{entries.reduce((s, e) => s + e.additions, 0)}
        </span>
        <span className="text-red-500 font-mono">
          -{entries.reduce((s, e) => s + e.deletions, 0)}
        </span>
      </div>
    </div>
  );
}

function DiffLineRow({ line }: { line: DiffLine }) {
  const bg =
    line.type === "add"
      ? "bg-green-500/10"
      : line.type === "remove"
        ? "bg-red-500/10"
        : "";
  const prefix = line.type === "add" ? "+" : line.type === "remove" ? "-" : " ";
  const textColor =
    line.type === "add"
      ? "text-green-400"
      : line.type === "remove"
        ? "text-red-400"
        : "text-[var(--color-text-secondary)]";

  return (
    <div className={`flex ${bg}`}>
      <span className="w-12 text-right pr-3 text-[var(--color-text-tertiary)] select-none shrink-0 py-0.5">
        {line.lineNumber}
      </span>
      <span className={`w-4 text-center select-none shrink-0 py-0.5 ${textColor}`}>{prefix}</span>
      <span className={`flex-1 py-0.5 pr-4 ${textColor} whitespace-pre`}>{line.content}</span>
    </div>
  );
}

function LogFilters({
  filters,
  agents,
  missions,
  updateFilter,
  resetFilters,
}: {
  filters: { agentId: string | null; logLevel: LogLevel | null; missionIdentifier: string | null; search: string };
  agents: SimulationAgent[];
  missions: SimulationMission[];
  updateFilter: <K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) => void;
  resetFilters: () => void;
}) {
  const hasFilters = filters.agentId || filters.logLevel || filters.missionIdentifier || filters.search;

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <input
        type="text"
        placeholder="Rechercher dans les logs..."
        value={filters.search}
        onChange={(e) => updateFilter("search", e.target.value)}
        className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] w-56"
      />
      <select
        value={filters.logLevel ?? ""}
        onChange={(e) => updateFilter("logLevel", (e.target.value || null) as LogLevel | null)}
        className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm text-[var(--color-text-primary)]"
      >
        <option value="">Tous les niveaux</option>
        <option value="info">Info</option>
        <option value="warn">Warning</option>
        <option value="error">Erreur</option>
        <option value="debug">Debug</option>
        <option value="system">Système</option>
      </select>
      <select
        value={filters.agentId ?? ""}
        onChange={(e) => updateFilter("agentId", e.target.value || null)}
        className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm text-[var(--color-text-primary)]"
      >
        <option value="">Tous les agents</option>
        {agents.map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
      </select>
      <select
        value={filters.missionIdentifier ?? ""}
        onChange={(e) => updateFilter("missionIdentifier", e.target.value || null)}
        className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm text-[var(--color-text-primary)]"
      >
        <option value="">Toutes les missions</option>
        {missions.map((m) => (
          <option key={m.id} value={m.identifier}>{m.identifier} — {m.title}</option>
        ))}
      </select>
      {hasFilters && (
        <button
          onClick={resetFilters}
          className="text-xs text-[var(--color-accent)] hover:underline"
        >
          Réinitialiser
        </button>
      )}
    </div>
  );
}

function LogView({ logs }: { logs: SimulationLogEntry[] }) {
  if (logs.length === 0) {
    return (
      <Card className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-8 text-center">
        <p className="text-[var(--color-text-tertiary)]">Aucun log à afficher</p>
      </Card>
    );
  }

  return (
    <Card className="bg-[#0d1117] border border-[var(--color-border)] rounded-xl overflow-hidden">
      <div className="p-2 border-b border-[var(--color-border)] flex items-center gap-2">
        <div className="w-3 h-3 rounded-full bg-red-500" />
        <div className="w-3 h-3 rounded-full bg-yellow-500" />
        <div className="w-3 h-3 rounded-full bg-green-500" />
        <span className="text-xs text-[var(--color-text-tertiary)] ml-2 font-mono">simulation.log</span>
      </div>
      <div className="max-h-96 overflow-y-auto p-3 space-y-0.5 font-mono text-xs">
        <AnimatePresence>
          {logs.map((log) => (
            <motion.div
              key={log.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-start gap-2 py-0.5 hover:bg-white/5 px-1 rounded"
            >
              <span className="text-gray-500 shrink-0">{formatTime(log.timestamp)}</span>
              <span
                className="shrink-0 uppercase font-semibold w-14 text-right"
                style={{ color: LOG_LEVEL_COLORS[log.level] }}
              >
                {log.level}
              </span>
              {log.agentName && (
                <span className="text-[var(--color-accent)] shrink-0">[{log.agentName}]</span>
              )}
              {log.missionIdentifier && (
                <span className="text-purple-400 shrink-0">{log.missionIdentifier}</span>
              )}
              <span className={`${log.level === "error" ? "text-red-400" : "text-gray-300"}`}>
                {log.message}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Card>
  );
}

function SnapshotView({
  before,
  current,
  progress,
}: {
  before: { missions: SimulationMission[]; agents: SimulationAgent[] };
  current: { missions: SimulationMission[]; agents: SimulationAgent[] } | null;
  after?: { missions: SimulationMission[]; agents: SimulationAgent[] };
  progress: number;
}) {
  const display = current ?? before;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Missions state */}
      <Card className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-4">
        <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">
          Missions ({progress}% avancement)
        </h3>
        <div className="space-y-2">
          {display.missions.map((mission, i) => {
            const beforeMission = before.missions[i];
            const changed = beforeMission && beforeMission.status !== mission.status;
            return (
              <motion.div
                key={mission.id}
                {...(changed ? cardHover : {})}
                className={`flex items-center justify-between p-3 rounded-lg transition-colors ${
                  changed ? "bg-[var(--color-accent)]/5 border border-[var(--color-accent)]/20" : "bg-[var(--color-bg-secondary)]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Badge className="bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] text-xs font-mono">
                    {mission.identifier}
                  </Badge>
                  <span className="text-sm text-[var(--color-text-primary)]">{mission.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  {changed && beforeMission && (
                    <>
                      <Badge style={{ backgroundColor: `${MISSION_STATUS_COLORS[beforeMission.status]}20`, color: MISSION_STATUS_COLORS[beforeMission.status] }} className="text-xs line-through opacity-60">
                        {beforeMission.status}
                      </Badge>
                      <span className="text-[var(--color-text-tertiary)]">→</span>
                    </>
                  )}
                  <Badge
                    style={{ backgroundColor: `${MISSION_STATUS_COLORS[mission.status]}20`, color: MISSION_STATUS_COLORS[mission.status] }}
                    className="text-xs"
                  >
                    {mission.status}
                  </Badge>
                </div>
              </motion.div>
            );
          })}
        </div>
      </Card>

      {/* Agents state */}
      <Card className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-4">
        <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">
          Agents
        </h3>
        <div className="space-y-2">
          {display.agents.map((agent, i) => {
            const beforeAgent = before.agents[i];
            const changed = beforeAgent && beforeAgent.status !== agent.status;
            const currentMission = agent.currentMissionId
              ? display.missions.find((m) => m.id === agent.currentMissionId)
              : null;
            return (
              <div
                key={agent.id}
                className={`flex items-center justify-between p-3 rounded-lg transition-colors ${
                  changed ? "bg-[var(--color-accent)]/5 border border-[var(--color-accent)]/20" : "bg-[var(--color-bg-secondary)]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-8 h-8 rounded-full bg-[var(--color-bg-tertiary)] flex items-center justify-center text-xs font-semibold text-[var(--color-text-secondary)]">
                      {agent.name.charAt(0)}
                    </div>
                    <div
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--color-bg-primary)]"
                      style={{ backgroundColor: agent.status === "running" ? "#22c55e" : agent.status === "idle" ? "#6b7280" : "#f59e0b" }}
                    />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-[var(--color-text-primary)]">{agent.name}</div>
                    <div className="text-xs text-[var(--color-text-tertiary)]">{agent.title}</div>
                  </div>
                </div>
                <div className="text-right">
                  {currentMission ? (
                    <Badge className="bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] text-xs font-mono">
                      {currentMission.identifier}
                    </Badge>
                  ) : (
                    <span className="text-xs text-[var(--color-text-tertiary)]">Aucune mission</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.floor(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  return `${mins}m${remSecs > 0 ? `${remSecs}s` : ""}`;
}
