import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition } from "@orchestrix/ui";
import {
  usePulseDetail,
  PULSE_STATUS_LABELS,
  PULSE_TRIGGER_LABELS,
  type PulseStatus,
  type PulseLog,
} from "./use-pulses.js";
import type { PulseTrigger } from "@orchestrix/shared";

type StatusBadgeKey = "backlog" | "todo" | "inProgress" | "inReview" | "done" | "blocked" | "cancelled";

const STATUS_BADGE_MAP: Record<string, StatusBadgeKey> = {
  pending: "todo",
  running: "inProgress",
  success: "done",
  failed: "blocked",
  cancelled: "cancelled",
};

const LOG_LEVEL_STYLES: Record<string, string> = {
  info: "text-[var(--color-text-secondary)]",
  warn: "text-[#d97706]",
  error: "text-[var(--color-danger)] font-medium",
  debug: "text-[var(--color-text-tertiary)]",
};

function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

function formatDuration(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const mins = Math.floor(ms / 60_000);
  const secs = Math.round((ms % 60_000) / 1000);
  return `${mins}m ${secs}s`;
}

function MetricCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)]">{label}</span>
      <span className="text-lg font-medium text-[var(--color-text-primary)] tabular-nums">{value}</span>
      {sub && <span className="text-[11px] text-[var(--color-text-tertiary)]">{sub}</span>}
    </div>
  );
}

function LogEntry({ log }: { log: PulseLog }) {
  const [expanded, setExpanded] = useState(false);
  const hasMetadata = log.metadata && Object.keys(log.metadata).length > 0;

  return (
    <div
      className={`px-3 py-1.5 font-mono text-xs border-b border-[var(--color-border)] last:border-b-0 hover:bg-[var(--color-surface-hover)] ${hasMetadata ? "cursor-pointer" : ""}`}
      onClick={() => hasMetadata && setExpanded(!expanded)}
    >
      <div className="flex items-start gap-3">
        <span className="text-[var(--color-text-tertiary)] whitespace-nowrap shrink-0">
          {formatTimestamp(log.createdAt)}
        </span>
        <span className={`w-12 shrink-0 uppercase text-[10px] font-bold ${LOG_LEVEL_STYLES[log.level] ?? LOG_LEVEL_STYLES.info}`}>
          {log.level}
        </span>
        <span className={`flex-1 break-all ${LOG_LEVEL_STYLES[log.level] ?? LOG_LEVEL_STYLES.info}`}>
          {log.message}
        </span>
        {hasMetadata && (
          <span className="text-[var(--color-text-tertiary)] shrink-0">
            {expanded ? "▼" : "▶"}
          </span>
        )}
      </div>
      {expanded && log.metadata && (
        <pre className="mt-1 ml-[calc(theme(spacing.3)+theme(spacing.12)+theme(spacing.3))] text-[10px] text-[var(--color-text-tertiary)] overflow-x-auto">
          {JSON.stringify(log.metadata, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function PulseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pulse, logs, streamChunks, loading, logsLoading, error, refreshLogs, cancel } = usePulseDetail(id);
  const [logFilter, setLogFilter] = useState<string>("all");
  const [cancelling, setCancelling] = useState(false);

  const filteredLogs = useMemo(() => {
    if (logFilter === "all") return logs;
    return logs.filter((l) => l.level === logFilter);
  }, [logs, logFilter]);

  const handleCancel = useCallback(async () => {
    setCancelling(true);
    try {
      await cancel();
    } finally {
      setCancelling(false);
    }
  }, [cancel]);

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-8">
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 bg-[var(--color-bg-tertiary)] rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !pulse) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-8">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-[var(--color-text-secondary)]">{error ?? "Pulse introuvable"}</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => navigate("/pulses")}>
              Retour aux pulses
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isActive = pulse.status === "pending" || pulse.status === "running";

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[1200px] mx-auto px-6 py-6">
        <div className="flex items-center gap-1.5 mb-4 text-[13px]">
          <button
            onClick={() => navigate("/pulses")}
            className="flex items-center gap-1 text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Pulses
          </button>
          <span className="text-[var(--color-text-tertiary)]">/</span>
          <span className="font-mono text-[var(--color-text-secondary)]">{pulse.id.slice(0, 8)}</span>
        </div>

        <div className="flex items-center justify-between mb-6 border-b border-[var(--color-border)] pb-4">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
              Pulse · {pulse.agentName}
            </h1>
            <Badge status={STATUS_BADGE_MAP[pulse.status] ?? "todo"}>
              {PULSE_STATUS_LABELS[pulse.status as PulseStatus] ?? pulse.status}
            </Badge>
            {isActive && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--color-border-focus)] opacity-60" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--color-border-focus)]" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isActive && (
              <Button variant="secondary" size="sm" onClick={handleCancel} disabled={cancelling}>
                {cancelling ? "Annulation..." : "Annuler"}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={refreshLogs}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="mr-1">
                <path d="M1.75 7a5.25 5.25 0 019.012-3.663M12.25 7a5.25 5.25 0 01-9.012 3.663" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M10.5 1.75v2.1h-2.1M3.5 12.25v-2.1h2.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Rafraîchir
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <MetricCard label="Durée" value={formatDuration(pulse.durationMs)} />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <MetricCard
                label="Tokens"
                value={((pulse.tokensIn ?? 0) + (pulse.tokensOut ?? 0)).toLocaleString("fr-FR")}
                sub={`In: ${(pulse.tokensIn ?? 0).toLocaleString("fr-FR")} / Out: ${(pulse.tokensOut ?? 0).toLocaleString("fr-FR")}`}
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <MetricCard label="Coût" value={(pulse.cost ?? 0) > 0 ? `$${(pulse.cost ?? 0).toFixed(4)}` : "—"} />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <MetricCard
                label="Déclencheur"
                value={PULSE_TRIGGER_LABELS[pulse.triggeredBy as PulseTrigger] ?? pulse.triggeredBy ?? "—"}
              />
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
          <Card className="lg:col-span-1">
            <CardContent className="p-4">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)] mb-3">Détails</h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">ID</dt>
                  <dd className="font-mono text-xs text-[var(--color-text-secondary)]">{pulse.id.slice(0, 12)}…</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Agent</dt>
                  <dd className="text-[var(--color-text-primary)]">{pulse.agentName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Type</dt>
                  <dd className="text-[var(--color-text-secondary)]">{pulse.type}</dd>
                </div>
                {pulse.missionTitle && (
                  <div className="flex justify-between">
                    <dt className="text-[var(--color-text-tertiary)]">Mission</dt>
                    <dd className="text-[var(--color-text-secondary)] truncate max-w-[150px]">{pulse.missionTitle}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Début</dt>
                  <dd className="text-[var(--color-text-secondary)]">{pulse.startedAt ? formatTimestamp(pulse.startedAt) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Fin</dt>
                  <dd className="text-[var(--color-text-secondary)]">{pulse.finishedAt ? formatTimestamp(pulse.finishedAt) : "—"}</dd>
                </div>
                {pulse.simulation && (
                  <div className="flex justify-between">
                    <dt className="text-[var(--color-text-tertiary)]">Mode</dt>
                    <dd><Badge variant="warning">Simulation</Badge></dd>
                  </div>
                )}
                {pulse.errorMessage && (
                  <div className="mt-3 p-2 rounded bg-[#fef2f2] border border-[#fecaca] text-xs text-[var(--color-danger)]">
                    {pulse.errorMessage}
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardContent className="p-4">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)] mb-3">Timeline</h3>
              <div className="relative">
                <div className="absolute left-3 top-0 bottom-0 w-px bg-[var(--color-border)]" />
                <div className="space-y-3 pl-8">
                  <TimelineEvent
                    label="Créé"
                    time={pulse.startedAt}
                    active={pulse.status === "pending"}
                    icon={
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.5" />
                      </svg>
                    }
                  />
                  <TimelineEvent
                    label="Démarré"
                    time={pulse.startedAt}
                    active={pulse.status === "running"}
                    icon={
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <path d="M4 3l5 3-5 3V3z" fill="currentColor" />
                      </svg>
                    }
                  />
                  {pulse.finishedAt && (
                    <TimelineEvent
                      label={pulse.status === "success" ? "Terminé" : pulse.status === "failed" ? "Échoué" : "Annulé"}
                      time={pulse.finishedAt}
                      active={false}
                      icon={
                        pulse.status === "success" ? (
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M3 6l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        ) : (
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                        )
                      }
                    />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)]">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)]">
                Logs ({filteredLogs.length})
                {isActive && <span className="ml-2 text-xs text-[var(--color-border-focus)]">Live</span>}
              </h3>
              <div className="flex items-center gap-2">
                <select
                  className="h-7 rounded border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-2 text-xs text-[var(--color-text-primary)] cursor-pointer"
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                >
                  <option value="all">Tous</option>
                  <option value="info">Info</option>
                  <option value="warn">Warning</option>
                  <option value="error">Error</option>
                  <option value="debug">Debug</option>
                </select>
              </div>
            </div>
            <div className="max-h-[500px] overflow-y-auto bg-[var(--color-bg-primary)]">
              {logsLoading && filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-sm text-[var(--color-text-tertiary)]">
                  Chargement des logs...
                </div>
              ) : filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-sm text-[var(--color-text-tertiary)]">
                  Aucun log disponible
                </div>
              ) : (
                filteredLogs.map((log) => <LogEntry key={log.id} log={log} />)
              )}
            </div>
          </CardContent>
        </Card>

        {streamChunks.length > 0 && (
          <Card className="mt-4">
            <CardContent className="p-0">
              <div className="p-3 border-b border-[var(--color-border)] flex items-center justify-between">
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-tertiary)]">
                  Stream CLI en direct
                </h3>
                <span className="text-xs text-[var(--color-text-tertiary)]">
                  {streamChunks.length} chunk{streamChunks.length > 1 ? "s" : ""}
                </span>
              </div>
              <LiveStream chunks={streamChunks} />
            </CardContent>
          </Card>
        )}
      </motion.div>
    </TooltipProvider>
  );
}

function LiveStream({ chunks }: { chunks: Array<{ stream: "stdout" | "stderr"; text: string; at: string }> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Auto-scroll to bottom on new chunks unless the user has scrolled up.
    const el = ref.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, [chunks.length]);

  return (
    <div
      ref={ref}
      className="max-h-[300px] overflow-y-auto bg-[var(--color-bg-inset)] font-mono text-[11px] p-3 whitespace-pre-wrap"
    >
      {chunks.map((c, i) => (
        <span
          key={i}
          className={
            c.stream === "stderr"
              ? "text-[var(--color-warning)]"
              : "text-[var(--color-text-secondary)]"
          }
        >
          {c.text}
        </span>
      ))}
    </div>
  );
}

function TimelineEvent({
  label,
  time,
  active,
  icon,
}: {
  label: string;
  time: string | null;
  active: boolean;
  icon: React.ReactNode;
}) {
  return (
    <div className="relative flex items-center gap-3">
      <div className={`absolute -left-8 w-6 h-6 rounded-full flex items-center justify-center ${
        active
          ? "bg-[var(--color-info-bg)] text-[var(--color-border-focus)] ring-2 ring-primary-300"
          : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-tertiary)]"
      }`}>
        {icon}
      </div>
      <span className={`text-sm ${active ? "text-[var(--color-text-primary)] font-medium" : "text-[var(--color-text-secondary)]"}`}>
        {label}
      </span>
      {time && (
        <span className="text-xs text-[var(--color-text-tertiary)]">
          {formatTimestamp(time)}
        </span>
      )}
      {active && (
        <span className="relative flex h-2 w-2 ml-1">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-primary-500" />
        </span>
      )}
    </div>
  );
}
