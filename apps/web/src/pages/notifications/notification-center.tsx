import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Badge, Card, Button, TooltipProvider } from "@orchestrix/ui";
import { pageTransition, fadeIn, listStagger, cardHover, pulseIndicator } from "@orchestrix/ui";
import { useNotifications } from "./use-notifications.js";
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENTS,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationItem,
  type NotificationSeverity,
} from "./mock-notifications-data.js";

type ReadFilter = "all" | "unread" | "read";

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_app: "In-app",
  email: "Email",
  slack: "Slack",
  discord: "Discord",
};

const CHANNEL_ICONS: Record<NotificationChannel, string> = {
  in_app: "●",
  email: "✉",
  slack: "#",
  discord: "▣",
};

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  alert_underperformance: "Sous-performance",
  alert_budget_critical: "Budget critique",
  alert_mission_blocked: "Mission bloquée",
  alert_agent_idle: "Agent inactif",
  mission_assigned: "Mission assignée",
  mission_status_changed: "Statut mission",
  mention: "Mention",
  approval_requested: "Approbation",
  system: "Système",
};

const SEVERITY_COLORS: Record<NotificationSeverity, string> = {
  info: "#6366f1",
  warning: "#f59e0b",
  critical: "#ef4444",
  success: "#22c55e",
};

const SEVERITY_LABELS: Record<NotificationSeverity, string> = {
  info: "Info",
  warning: "Avertissement",
  critical: "Critique",
  success: "Succès",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "à l'instant";
  if (diff < 3600_000) return `il y a ${Math.round(diff / 60_000)}min`;
  if (diff < 86400_000) return `il y a ${Math.round(diff / 3600_000)}h`;
  return `il y a ${Math.round(diff / 86400_000)}j`;
}

function NotificationRow({
  notif,
  onRead,
  onUnread,
  onArchive,
  onReply,
}: {
  notif: NotificationItem;
  onRead: (id: string) => void;
  onUnread: (id: string) => void;
  onArchive: (id: string) => void;
  onReply: (id: string) => void;
}) {
  const isUnread = notif.readAt === null;
  const color = SEVERITY_COLORS[notif.severity];
  const isAlert = notif.severity === "critical" || notif.severity === "warning";

  return (
    <motion.div
      className={`relative flex gap-3 px-4 py-3 rounded-lg border transition-colors ${
        isUnread
          ? "bg-[var(--color-bg-elevated)] border-[var(--color-border-focus)]"
          : "bg-[var(--color-bg-elevated)] border-[var(--color-border)] hover:border-[var(--color-border-hover)]"
      }`}
      variants={listStagger.item}
      {...cardHover}
      layout
    >
      {/* Severity bar */}
      <span
        aria-hidden
        className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full"
        style={{ backgroundColor: color }}
      />

      <div className="flex flex-col items-center pt-1 pl-2">
        {isUnread ? (
          <span className="relative flex h-2.5 w-2.5">
            {isAlert && (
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
        ) : (
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--color-bg-tertiary)]" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`text-sm truncate ${
              isUnread
                ? "font-semibold text-[var(--color-text-primary)]"
                : "font-medium text-[var(--color-text-secondary)]"
            }`}
          >
            {notif.title}
          </span>
          <Badge
            status={
              notif.severity === "critical"
                ? "blocked"
                : notif.severity === "success"
                  ? "done"
                  : notif.severity === "warning"
                    ? "todo"
                    : "inProgress"
            }
          >
            {SEVERITY_LABELS[notif.severity]}
          </Badge>
          <span className="text-xs text-[var(--color-text-tertiary)]">
            {CATEGORY_LABELS[notif.type] ?? notif.type}
          </span>
        </div>
        {notif.body && (
          <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
            {notif.body}
          </p>
        )}
        <div className="flex items-center gap-3 mt-2">
          {notif.agentName && (
            <span className="text-xs text-[var(--color-text-tertiary)]">
              Agent : {notif.agentName}
            </span>
          )}
          <span className="text-xs text-[var(--color-text-tertiary)]">
            {timeAgo(notif.createdAt)}
          </span>
          {notif.channelsSent.length > 0 && (
            <span className="flex items-center gap-1 text-xs text-[var(--color-text-tertiary)]">
              {notif.channelsSent.map((c) => (
                <span
                  key={c}
                  title={CHANNEL_LABELS[c]}
                  className="inline-flex items-center justify-center w-5 h-5 rounded bg-[var(--color-bg-tertiary)] text-[10px]"
                >
                  {CHANNEL_ICONS[c]}
                </span>
              ))}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 self-start">
        {(notif.type === "mention" ||
          notif.type === "mission_assigned" ||
          notif.type === "mission_status_changed" ||
          notif.type === "approval_requested" ||
          notif.type === "alert_mission_blocked") && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onReply(notif.id)}
            aria-label="Répondre / ouvrir"
          >
            Répondre
          </Button>
        )}
        {isUnread ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRead(notif.id)}
            aria-label="Marquer comme lu"
          >
            Marquer lu
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onUnread(notif.id)}
            aria-label="Marquer comme non-lu"
          >
            Non-lu
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onArchive(notif.id)}
          aria-label="Archiver"
        >
          Archiver
        </Button>
      </div>
    </motion.div>
  );
}

export function NotificationCenterPage() {
  const {
    notifications,
    preferences,
    loading,
    lastRefresh,
    refresh,
    markRead,
    markUnread,
    markAllRead,
    archive,
    reply,
    togglePreference,
  } = useNotifications(30_000);

  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [channelFilter, setChannelFilter] = useState<NotificationChannel | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<NotificationCategory | "all">("all");
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<"all" | "24h" | "7d" | "30d">("all");
  const [showPrefs, setShowPrefs] = useState(false);

  const visible = useMemo(() => notifications.filter((n) => n.archivedAt === null), [notifications]);

  const agentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const n of visible) {
      if (n.agentName) set.add(n.agentName);
    }
    return Array.from(set).sort();
  }, [visible]);

  const filtered = useMemo(() => {
    const cutoff =
      dateFilter === "24h"
        ? Date.now() - 86_400_000
        : dateFilter === "7d"
          ? Date.now() - 7 * 86_400_000
          : dateFilter === "30d"
            ? Date.now() - 30 * 86_400_000
            : 0;
    return visible.filter((n) => {
      if (readFilter === "unread" && n.readAt !== null) return false;
      if (readFilter === "read" && n.readAt === null) return false;
      if (channelFilter !== "all" && !n.channelsSent.includes(channelFilter)) return false;
      if (categoryFilter !== "all" && n.type !== categoryFilter) return false;
      if (agentFilter !== "all" && n.agentName !== agentFilter) return false;
      if (cutoff > 0 && new Date(n.createdAt).getTime() < cutoff) return false;
      return true;
    });
  }, [visible, readFilter, channelFilter, categoryFilter, agentFilter, dateFilter]);

  const counts = useMemo(() => {
    const total = visible.length;
    const unread = visible.filter((n) => n.readAt === null).length;
    const critical = visible.filter((n) => n.severity === "critical" && n.readAt === null).length;
    return { total, unread, critical };
  }, [visible]);

  const prefMatrix = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const p of preferences) {
      map.set(`${p.channel}|${p.eventType}`, p.enabled);
    }
    return map;
  }, [preferences]);

  if (loading && notifications.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <motion.div {...fadeIn} className="text-[var(--color-text-secondary)]">
          Chargement des notifications...
        </motion.div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <motion.div className="min-h-screen bg-[var(--color-bg-secondary)]" {...pageTransition}>
        {/* Header */}
        <header className="sticky top-0 z-10 bg-[var(--color-bg-primary)] border-b border-[var(--color-border)] px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
                Centre de notifications
              </h1>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                {counts.unread} non-lue{counts.unread > 1 ? "s" : ""} · {counts.total} au total ·
                Dernière mise à jour {lastRefresh.toLocaleTimeString("fr-FR")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={markAllRead}
                disabled={counts.unread === 0}
              >
                Tout marquer comme lu
              </Button>
              <Button
                variant={showPrefs ? "primary" : "secondary"}
                size="sm"
                onClick={() => setShowPrefs((v) => !v)}
              >
                Préférences
              </Button>
              <Button variant="ghost" size="sm" onClick={refresh}>
                Actualiser
              </Button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-6 py-6 space-y-6">
          {/* KPI strip */}
          <div className="grid grid-cols-3 gap-3">
            <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
              <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
                Total
              </p>
              <p className="text-2xl font-bold mt-1 tabular-nums text-[var(--color-text-primary)]">
                {counts.total}
              </p>
            </Card>
            <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
              <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
                Non-lues
              </p>
              <p
                className="text-2xl font-bold mt-1 tabular-nums"
                style={{ color: counts.unread > 0 ? "#6366f1" : undefined }}
              >
                {counts.unread}
              </p>
            </Card>
            <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
              <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
                Critiques
              </p>
              <p
                className="text-2xl font-bold mt-1 tabular-nums"
                style={{ color: counts.critical > 0 ? "#ef4444" : undefined }}
              >
                {counts.critical}
              </p>
            </Card>
          </div>

          {/* Filters */}
          <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
            <div className="flex flex-wrap items-center gap-4">
              {/* Read state */}
              <div className="flex items-center gap-1 bg-[var(--color-bg-tertiary)] rounded-lg p-1">
                {(["all", "unread", "read"] as ReadFilter[]).map((f) => {
                  const labels: Record<ReadFilter, string> = {
                    all: "Toutes",
                    unread: "Non-lues",
                    read: "Lues",
                  };
                  return (
                    <button
                      key={f}
                      onClick={() => setReadFilter(f)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        readFilter === f
                          ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                          : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      {labels[f]}
                    </button>
                  );
                })}
              </div>

              {/* Channel */}
              <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                Canal
                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value as NotificationChannel | "all")}
                  className="px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
                >
                  <option value="all">Tous</option>
                  {NOTIFICATION_CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {CHANNEL_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>

              {/* Category */}
              <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                Type
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as NotificationCategory | "all")}
                  className="px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
                >
                  <option value="all">Tous</option>
                  {NOTIFICATION_EVENTS.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>

              {/* Agent */}
              <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                Agent
                <select
                  value={agentFilter}
                  onChange={(e) => setAgentFilter(e.target.value)}
                  className="px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
                >
                  <option value="all">Tous</option>
                  {agentOptions.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>

              {/* Date */}
              <div className="flex items-center gap-1 bg-[var(--color-bg-tertiary)] rounded-lg p-1">
                {(["all", "24h", "7d", "30d"] as const).map((f) => {
                  const labels = { all: "Tout", "24h": "24h", "7d": "7j", "30d": "30j" };
                  return (
                    <button
                      key={f}
                      onClick={() => setDateFilter(f)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        dateFilter === f
                          ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                          : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      {labels[f]}
                    </button>
                  );
                })}
              </div>

              <span className="ml-auto text-xs text-[var(--color-text-tertiary)] tabular-nums">
                {filtered.length} affichée{filtered.length > 1 ? "s" : ""}
              </span>
            </div>
          </Card>

          {/* Preferences panel */}
          <AnimatePresence>
            {showPrefs && (
              <motion.div
                key="prefs"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
              >
                <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-medium text-[var(--color-text-primary)]">
                        Préférences de notification
                      </p>
                      <p className="text-xs text-[var(--color-text-tertiary)]">
                        Choisissez les canaux pour chaque type d'événement.
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[var(--color-text-tertiary)] uppercase tracking-wider">
                          <th className="text-left font-medium py-2 pr-4">Type d'événement</th>
                          {NOTIFICATION_CHANNELS.map((c) => (
                            <th key={c} className="text-center font-medium py-2 px-2">
                              {CHANNEL_LABELS[c]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {NOTIFICATION_EVENTS.map((event) => (
                          <tr
                            key={event}
                            className="border-t border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)]/50"
                          >
                            <td className="py-2 pr-4 text-[var(--color-text-primary)]">
                              {CATEGORY_LABELS[event]}
                            </td>
                            {NOTIFICATION_CHANNELS.map((channel) => {
                              const enabled = prefMatrix.get(`${channel}|${event}`) ?? false;
                              return (
                                <td key={channel} className="text-center py-2 px-2">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={enabled}
                                    onClick={() => togglePreference(channel, event)}
                                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                      enabled
                                        ? "bg-[var(--color-border-focus)]"
                                        : "bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]"
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                        enabled ? "translate-x-5" : "translate-x-1"
                                      }`}
                                    />
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {/* List */}
          <motion.div
            className="space-y-2"
            variants={listStagger.container}
            initial="hidden"
            animate="visible"
          >
            <AnimatePresence initial={false}>
              {filtered.map((n) => (
                <NotificationRow
                  key={n.id}
                  notif={n}
                  onRead={markRead}
                  onUnread={markUnread}
                  onArchive={archive}
                  onReply={reply}
                />
              ))}
            </AnimatePresence>
            {filtered.length === 0 && (
              <p className="text-sm text-[var(--color-text-tertiary)] text-center py-12">
                Aucune notification avec ces filtres.
              </p>
            )}
          </motion.div>
        </main>
      </motion.div>
    </TooltipProvider>
  );
}
