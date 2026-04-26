import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Badge,
  Card,
  Button,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, fadeIn, listStagger, cardHover, pulseIndicator } from "@orchestrix/ui";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RTooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { AGENT_STATUS_COLORS, timeAgo } from "@orchestrix/shared";
import { useDashboard } from "./use-dashboard.js";
import type { DashboardAgent, DashboardPulse } from "./types.js";

type TabKey = "agents" | "pulses" | "costs";
type AgentFilter = "all" | "running" | "idle" | "paused" | "error";
type PulseFilter = "all" | "running" | "pending" | "completed" | "failed";

const STATUS_COLORS = AGENT_STATUS_COLORS;

const PULSE_STATUS_COLORS: Record<string, string> = {
  pending: "#a78bfa",
  running: "#22c55e",
  completed: "#6366f1",
  failed: "#ef4444",
};

const CHART_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899"];

function formatCents(cents: number): string {
  return `${(cents / 100).toFixed(2)} €`;
}

function formatDuration(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;
  if (ms < 3600_000) return `${Math.round(ms / 60_000)}min`;
  return `${(ms / 3600_000).toFixed(1)}h`;
}

function StatusDot({ status }: { status: string }) {
  const color = STATUS_COLORS[status] ?? "#6b7280";
  const isActive = status === "running";
  return (
    <span className="relative flex h-2.5 w-2.5">
      {isActive && (
        <motion.span
          className="absolute inline-flex h-full w-full rounded-full opacity-75"
          style={{ backgroundColor: color }}
          {...pulseIndicator}
        />
      )}
      <span
        className="relative inline-flex rounded-full h-2.5 w-2.5"
        style={{ backgroundColor: color }}
      />
    </span>
  );
}

function BudgetBar({ spent, total }: { spent: number; total: number }) {
  const pct = total > 0 ? Math.min((spent / total) * 100, 100) : 0;
  const color = pct > 90 ? "#ef4444" : pct > 70 ? "#f59e0b" : "#22c55e";
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-1.5 rounded-full bg-[var(--color-bg-tertiary)] overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>
      <span className="text-xs text-[var(--color-text-tertiary)] tabular-nums w-10 text-right">
        {Math.round(pct)}%
      </span>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  color,
  delay = 0,
}: {
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
      className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-4 py-3"
    >
      <p className="text-[11px] font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
        {label}
      </p>
      <p
        className="text-[22px] font-medium mt-1 tabular-nums leading-tight"
        style={{ color: color ?? "var(--color-text-primary)" }}
      >
        {value}
      </p>
      {sub && (
        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{sub}</p>
      )}
    </motion.div>
  );
}

function AgentRow({ agent }: { agent: DashboardAgent }) {
  const statusLabel = { idle: "Inactif", running: "En cours", paused: "En pause", error: "Erreur" };
  return (
    <motion.div
      className="flex items-center gap-4 px-4 py-3 rounded-lg bg-[var(--color-bg-elevated)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] transition-colors"
      variants={listStagger.item}
      {...cardHover}
      layout
    >
      <StatusDot status={agent.status} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm text-[var(--color-text-primary)] truncate">
            {agent.name}
          </span>
          <Badge status={agent.status === "running" ? "inProgress" : agent.status === "error" ? "blocked" : undefined} variant={agent.status !== "running" && agent.status !== "error" ? "secondary" : undefined}>
            {statusLabel[agent.status] ?? agent.status}
          </Badge>
        </div>
        <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
          {agent.activeMission ?? agent.title}
        </p>
      </div>
      <div className="w-32 hidden sm:block">
        <BudgetBar spent={agent.spentMonthlyCents} total={agent.budgetMonthlyCents} />
      </div>
      <div className="text-right">
        <p className="text-xs font-medium tabular-nums text-[var(--color-text-primary)]">
          {formatCents(agent.spentMonthlyCents)}
        </p>
        <p className="text-xs text-[var(--color-text-tertiary)]">
          / {formatCents(agent.budgetMonthlyCents)}
        </p>
      </div>
      {agent.lastPulseAt && (
        <span className="text-xs text-[var(--color-text-tertiary)] w-20 text-right hidden md:block">
          {timeAgo(agent.lastPulseAt)}
        </span>
      )}
    </motion.div>
  );
}

function PulseRow({ pulse }: { pulse: DashboardPulse }) {
  const statusLabel = { pending: "En attente", running: "En cours", completed: "Terminé", failed: "Échoué" };
  const typeLabel = { heartbeat: "Heartbeat", task: "Tâche", review: "Revue" };
  const badgeStatus = pulse.status === "running" ? "inProgress" as const : pulse.status === "completed" ? "done" as const : pulse.status === "failed" ? "blocked" as const : "todo" as const;
  return (
    <motion.div
      className="flex items-center gap-4 px-4 py-3 rounded-lg bg-[var(--color-bg-elevated)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] transition-colors"
      variants={listStagger.item}
      layout
    >
      <span
        className="flex-shrink-0 w-2 h-2 rounded-full"
        style={{ backgroundColor: PULSE_STATUS_COLORS[pulse.status] }}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[var(--color-text-primary)]">
            {pulse.agentName}
          </span>
          <Badge status={badgeStatus}>{statusLabel[pulse.status]}</Badge>
          <span className="text-xs text-[var(--color-text-tertiary)]">
            {typeLabel[pulse.type]}
          </span>
        </div>
        {pulse.missionTitle && (
          <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
            {pulse.missionTitle}
          </p>
        )}
      </div>
      <div className="text-right hidden sm:block">
        <p className="text-xs tabular-nums text-[var(--color-text-secondary)]">
          {pulse.tokensIn.toLocaleString()} / {pulse.tokensOut.toLocaleString()} tokens
        </p>
      </div>
      {pulse.durationMs && (
        <span className="text-xs tabular-nums text-[var(--color-text-tertiary)] w-14 text-right">
          {formatDuration(pulse.durationMs)}
        </span>
      )}
      <span className="text-xs tabular-nums font-medium text-[var(--color-text-primary)] w-14 text-right">
        {pulse.cost.toFixed(2)} €
      </span>
      <span className="text-xs text-[var(--color-text-tertiary)] w-20 text-right hidden md:block">
        {timeAgo(pulse.startedAt)}
      </span>
    </motion.div>
  );
}

export function DashboardPage() {
  const { data, loading, lastRefresh, refresh } = useDashboard(30_000);
  const [activeTab, setActiveTab] = useState<TabKey>("agents");
  const [agentFilter, setAgentFilter] = useState<AgentFilter>("all");
  const [pulseFilter, setPulseFilter] = useState<PulseFilter>("all");
  const [costPeriod, setCostPeriod] = useState<7 | 14>(7);

  const filteredAgents = useMemo(() => {
    if (agentFilter === "all") return data.agents;
    return data.agents.filter((a) => a.status === agentFilter);
  }, [data.agents, agentFilter]);

  const filteredPulses = useMemo(() => {
    if (pulseFilter === "all") return data.pulses;
    return data.pulses.filter((p) => p.status === pulseFilter);
  }, [data.pulses, pulseFilter]);

  const kpis = useMemo(() => {
    const agents = data.agents;
    const pulses = data.pulses;
    const running = agents.filter((a) => a.status === "running").length;
    const errors = agents.filter((a) => a.status === "error").length;
    const totalBudget = agents.reduce((s, a) => s + a.budgetMonthlyCents, 0);
    const totalSpent = agents.reduce((s, a) => s + a.spentMonthlyCents, 0);
    const activePulses = pulses.filter((p) => p.status === "running" || p.status === "pending").length;
    const todayCost = data.dailyCosts
      .filter((c) => c.date === new Date().toISOString().slice(0, 10))
      .reduce((s, c) => s + c.costCents, 0);
    return { running, errors, totalBudget, totalSpent, activePulses, todayCost, total: agents.length };
  }, [data]);

  const costChartData = useMemo(() => {
    const days = costPeriod;
    const byDate = new Map<string, number>();
    for (const entry of data.dailyCosts) {
      byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + entry.costCents);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-days)
      .map(([date, cents]) => ({
        date: new Date(date).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }),
        cout: +(cents / 100).toFixed(2),
      }));
  }, [data.dailyCosts, costPeriod]);

  const costByAgent = useMemo(() => {
    const map = new Map<string, { name: string; cost: number }>();
    for (const entry of data.dailyCosts) {
      const prev = map.get(entry.agentId);
      map.set(entry.agentId, {
        name: entry.agentName,
        cost: (prev?.cost ?? 0) + entry.costCents,
      });
    }
    return Array.from(map.values())
      .sort((a, b) => b.cost - a.cost)
      .map((e) => ({ name: e.name, value: +(e.cost / 100).toFixed(2) }));
  }, [data.dailyCosts]);

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "agents", label: "Agents", count: data.agents.length },
    { key: "pulses", label: "Pulses", count: data.pulses.length },
    { key: "costs", label: "Coûts", count: 0 },
  ];

  if (loading && !data.agents.length) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <motion.div {...fadeIn} className="text-[var(--color-text-secondary)]">
          Chargement du dashboard...
        </motion.div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <motion.div
        className="min-h-screen bg-[var(--color-bg-primary)]"
        {...pageTransition}
      >
        <header className="sticky top-0 z-10 bg-[var(--color-bg-primary)]/95 backdrop-blur-sm border-b border-[var(--color-border)] px-6 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div>
              <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
                Vue d&apos;ensemble
              </h1>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                Dernière mise à jour : {lastRefresh.toLocaleTimeString("fr-FR")}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                <motion.span
                  className="w-1.5 h-1.5 rounded-full bg-[var(--color-success)]"
                  {...pulseIndicator}
                />
                Auto 30s
              </div>
              <Button variant="ghost" size="sm" onClick={refresh}>
                Actualiser
              </Button>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiCard label="Agents actifs" value={kpis.running} sub={`sur ${kpis.total}`} delay={0} />
            <KpiCard label="Pulses actifs" value={kpis.activePulses} delay={0.05} />
            <KpiCard label="Erreurs" value={kpis.errors} color={kpis.errors > 0 ? "var(--color-danger)" : undefined} delay={0.1} />
            <KpiCard label="Budget mensuel" value={formatCents(kpis.totalBudget)} delay={0.15} />
            <KpiCard
              label="Dépensé"
              value={formatCents(kpis.totalSpent)}
              sub={`${Math.round((kpis.totalSpent / Math.max(kpis.totalBudget, 1)) * 100)}% du budget`}
              color={kpis.totalSpent / Math.max(kpis.totalBudget, 1) > 0.8 ? "#f59e0b" : undefined}
              delay={0.2}
            />
            <KpiCard label="Coût aujourd'hui" value={formatCents(kpis.todayCost)} delay={0.25} />
          </div>

          {/* Tabs */}
          <div className="flex gap-1 bg-[var(--color-bg-tertiary)] rounded-lg p-1 w-fit">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === tab.key
                    ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className="ml-1.5 text-xs text-[var(--color-text-tertiary)]">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {/* Agents Tab */}
            {activeTab === "agents" && (
              <motion.div key="agents" {...fadeIn} className="space-y-4">
                <div className="flex items-center gap-2">
                  {(["all", "running", "idle", "paused", "error"] as AgentFilter[]).map((f) => {
                    const labels: Record<AgentFilter, string> = {
                      all: "Tous",
                      running: "En cours",
                      idle: "Inactifs",
                      paused: "En pause",
                      error: "Erreurs",
                    };
                    return (
                      <button
                        key={f}
                        onClick={() => setAgentFilter(f)}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                          agentFilter === f
                            ? "bg-[var(--color-border-focus)] text-white"
                            : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border)]"
                        }`}
                      >
                        {labels[f]}
                        {f !== "all" && (
                          <span className="ml-1 opacity-75">
                            {data.agents.filter((a) => a.status === f).length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <motion.div
                  className="space-y-2"
                  variants={listStagger.container}
                  initial="hidden"
                  animate="visible"
                >
                  {filteredAgents.map((agent) => (
                    <AgentRow key={agent.id} agent={agent} />
                  ))}
                  {filteredAgents.length === 0 && (
                    <p className="text-sm text-[var(--color-text-tertiary)] text-center py-8">
                      Aucun agent avec ce filtre.
                    </p>
                  )}
                </motion.div>
              </motion.div>
            )}

            {/* Pulses Tab */}
            {activeTab === "pulses" && (
              <motion.div key="pulses" {...fadeIn} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {(["all", "running", "pending", "completed", "failed"] as PulseFilter[]).map((f) => {
                      const labels: Record<PulseFilter, string> = {
                        all: "Tous",
                        running: "En cours",
                        pending: "En attente",
                        completed: "Terminés",
                        failed: "Échoués",
                      };
                      return (
                        <button
                          key={f}
                          onClick={() => setPulseFilter(f)}
                          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                            pulseFilter === f
                              ? "bg-[var(--color-border-focus)] text-white"
                              : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border)]"
                          }`}
                        >
                          {labels[f]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Activity chart */}
                <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                  <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
                    Activité par heure (24h)
                  </p>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={data.hourlyActivity}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }} />
                      <YAxis tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }} />
                      <RTooltip
                        contentStyle={{
                          backgroundColor: "var(--color-bg-elevated)",
                          border: "1px solid var(--color-border)",
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="pulses" name="Pulses" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>

                {/* Pulse list */}
                <motion.div
                  className="space-y-2"
                  variants={listStagger.container}
                  initial="hidden"
                  animate="visible"
                >
                  {filteredPulses.map((pulse) => (
                    <PulseRow key={pulse.id} pulse={pulse} />
                  ))}
                  {filteredPulses.length === 0 && (
                    <p className="text-sm text-[var(--color-text-tertiary)] text-center py-8">
                      Aucun pulse avec ce filtre.
                    </p>
                  )}
                </motion.div>
              </motion.div>
            )}

            {/* Costs Tab */}
            {activeTab === "costs" && (
              <motion.div key="costs" {...fadeIn} className="space-y-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCostPeriod(7)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      costPeriod === 7
                        ? "bg-[var(--color-border-focus)] text-white"
                        : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border)]"
                    }`}
                  >
                    7 jours
                  </button>
                  <button
                    onClick={() => setCostPeriod(14)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      costPeriod === 14
                        ? "bg-[var(--color-border-focus)] text-white"
                        : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border)]"
                    }`}
                  >
                    14 jours
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Cost over time */}
                  <Card className="lg:col-span-2 p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                    <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
                      Dépenses cumulées
                    </p>
                    <ResponsiveContainer width="100%" height={280}>
                      <AreaChart data={costChartData}>
                        <defs>
                          <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }} />
                        <YAxis tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }} unit=" €" />
                        <RTooltip
                          contentStyle={{
                            backgroundColor: "var(--color-bg-elevated)",
                            border: "1px solid var(--color-border)",
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                          formatter={(v) => [`${Number(v).toFixed(2)} €`, "Coût"]}
                        />
                        <Area
                          type="monotone"
                          dataKey="cout"
                          stroke="#6366f1"
                          fill="url(#costGrad)"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </Card>

                  {/* Cost by agent pie */}
                  <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                    <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
                      Répartition par agent
                    </p>
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={costByAgent}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={80}
                          paddingAngle={2}
                          dataKey="value"
                          nameKey="name"
                        >
                          {costByAgent.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <RTooltip
                          contentStyle={{
                            backgroundColor: "var(--color-bg-elevated)",
                            border: "1px solid var(--color-border)",
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                          formatter={(v) => [`${Number(v).toFixed(2)} €`, ""]}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: 11, color: "var(--color-text-secondary)" }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </Card>
                </div>

                {/* Per-agent cost breakdown */}
                <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                  <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
                    Détail par agent
                  </p>
                  <div className="space-y-3">
                    {costByAgent.map((entry, i) => (
                      <div key={entry.name} className="flex items-center gap-3">
                        <span
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                        />
                        <span className="text-sm text-[var(--color-text-primary)] flex-1">
                          {entry.name}
                        </span>
                        <span className="text-sm font-medium tabular-nums text-[var(--color-text-primary)]">
                          {entry.value.toFixed(2)} €
                        </span>
                        <div className="w-24">
                          <BudgetBar
                            spent={entry.value * 100}
                            total={costByAgent.reduce((s, e) => s + e.value, 0) * 100}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </motion.div>
    </TooltipProvider>
  );
}
