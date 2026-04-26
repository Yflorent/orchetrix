import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Badge, Card, Button, TooltipProvider } from "@orchestrix/ui";
import { pageTransition, fadeIn, listStagger, cardHover } from "@orchestrix/ui";
import { timeAgo } from "@orchestrix/shared";
import { useGovernance } from "./use-governance.js";
import {
  ALL_PERMISSIONS,
  ACTION_LABELS,
  APPROVAL_TYPE_LABELS,
  SECRET_KIND_LABELS,
  type ApprovalItem,
  type ApprovalStatus,
  type ApprovalType,
  type AuditAction,
  type AuditEntry,
  type Permission,
  type RoleRow,
  type SecretItem,
} from "./types.js";

type Tab = "approvals" | "roles" | "audit" | "secrets";

const TAB_LABELS: Record<Tab, string> = {
  approvals: "Approbations",
  roles: "Rôles & permissions",
  audit: "Journal d'audit",
  secrets: "Secrets",
};

const TAB_ICONS: Record<Tab, string> = {
  approvals: "✓",
  roles: "⚙",
  audit: "◎",
  secrets: "⚿",
};



const APPROVAL_STATUS_BADGE: Record<ApprovalStatus, "todo" | "inProgress" | "done" | "blocked"> = {
  pending: "todo",
  approved: "done",
  rejected: "blocked",
  expired: "blocked",
};

const APPROVAL_STATUS_LABEL: Record<ApprovalStatus, string> = {
  pending: "En attente",
  approved: "Approuvée",
  rejected: "Refusée",
  expired: "Expirée",
};

// ----------- Approvals Tab -----------

function ApprovalCard({
  item,
  onDecide,
}: {
  item: ApprovalItem;
  onDecide: (id: string, approve: boolean, reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [expanded, setExpanded] = useState(false);
  const expiring = item.expiresAt && new Date(item.expiresAt).getTime() - Date.now() < 86_400_000;

  return (
    <motion.div variants={listStagger.item} {...cardHover} layout>
      <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                {item.summary}
              </span>
              <Badge status={APPROVAL_STATUS_BADGE[item.status]}>
                {APPROVAL_STATUS_LABEL[item.status]}
              </Badge>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]">
                {APPROVAL_TYPE_LABELS[item.type]}
              </span>
              {expiring && item.status === "pending" && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-medium">
                  Urgent · expire {timeAgo(item.expiresAt!)}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
              Demandé par <span className="text-[var(--color-text-secondary)]">{item.requesterName}</span>{" "}
              ({item.requesterKind}) · {timeAgo(item.createdAt)}
            </p>
            {item.justification && (
              <p className="text-xs text-[var(--color-text-secondary)] mt-2 leading-relaxed">
                {item.justification}
              </p>
            )}
            {item.decisionReason && (
              <p className="text-xs text-[var(--color-text-tertiary)] mt-2 italic">
                Décision : {item.decisionReason}
              </p>
            )}
          </div>
        </div>

        {item.status === "pending" && (
          <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
            {!expanded ? (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => setExpanded(true)}>
                  Décider
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setExpanded(true)}>
                  Voir détails
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <details className="text-xs">
                  <summary className="text-[var(--color-text-tertiary)] cursor-pointer">
                    Payload technique
                  </summary>
                  <pre className="mt-2 p-2 rounded bg-[var(--color-bg-tertiary)] text-[11px] text-[var(--color-text-secondary)] overflow-x-auto">
                    {JSON.stringify(item.data, null, 2)}
                  </pre>
                </details>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Motif de décision (visible dans l'audit)…"
                  rows={2}
                  className="w-full px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
                />
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => onDecide(item.id, true, reason || "Approuvé")}
                  >
                    Approuver
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => onDecide(item.id, false, reason || "Refusé")}
                  >
                    Refuser
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setExpanded(false)}>
                    Annuler
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </motion.div>
  );
}

function ApprovalsTab({
  approvals,
  onDecide,
}: {
  approvals: ApprovalItem[];
  onDecide: (id: string, approve: boolean, reason: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | "all">("pending");
  const [typeFilter, setTypeFilter] = useState<ApprovalType | "all">("all");

  const filtered = useMemo(
    () =>
      approvals.filter((a) => {
        if (statusFilter !== "all" && a.status !== statusFilter) return false;
        if (typeFilter !== "all" && a.type !== typeFilter) return false;
        return true;
      }),
    [approvals, statusFilter, typeFilter],
  );

  const counts = useMemo(() => {
    const pending = approvals.filter((a) => a.status === "pending").length;
    const urgent = approvals.filter(
      (a) => a.status === "pending" && a.expiresAt && new Date(a.expiresAt).getTime() - Date.now() < 86_400_000,
    ).length;
    return { pending, urgent };
  }, [approvals]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
            En attente
          </p>
          <p
            className="text-2xl font-bold mt-1 tabular-nums"
            style={{ color: counts.pending > 0 ? "#6366f1" : undefined }}
          >
            {counts.pending}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
            Urgent (≤24h)
          </p>
          <p
            className="text-2xl font-bold mt-1 tabular-nums"
            style={{ color: counts.urgent > 0 ? "#f59e0b" : undefined }}
          >
            {counts.urgent}
          </p>
        </Card>
      </div>

      <Card className="p-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-[var(--color-bg-tertiary)] rounded-lg p-1">
            {(["pending", "approved", "rejected", "all"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === s
                    ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {s === "all" ? "Toutes" : APPROVAL_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            Type
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as ApprovalType | "all")}
              className="px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
            >
              <option value="all">Tous</option>
              {(Object.keys(APPROVAL_TYPE_LABELS) as ApprovalType[]).map((t) => (
                <option key={t} value={t}>
                  {APPROVAL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      <motion.div className="space-y-2" variants={listStagger.container} initial="hidden" animate="visible">
        <AnimatePresence initial={false}>
          {filtered.map((a) => (
            <ApprovalCard key={a.id} item={a} onDecide={onDecide} />
          ))}
        </AnimatePresence>
        {filtered.length === 0 && (
          <p className="text-sm text-[var(--color-text-tertiary)] text-center py-12">
            Aucune approbation avec ces filtres.
          </p>
        )}
      </motion.div>
    </div>
  );
}

// ----------- Roles Tab -----------

function RolesTab({
  roles,
  onToggle,
  onDuplicate,
}: {
  roles: RoleRow[];
  onToggle: (roleId: string, permission: Permission) => void;
  onDuplicate: (roleId: string) => void;
}) {
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? "");
  const selected = roles.find((r) => r.id === selectedRoleId) ?? roles[0];

  const permissionsByGroup = useMemo(() => {
    const map = new Map<string, typeof ALL_PERMISSIONS>();
    for (const p of ALL_PERMISSIONS) {
      const arr = map.get(p.group) ?? [];
      arr.push(p);
      map.set(p.group, arr);
    }
    return map;
  }, []);

  if (!selected) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">Aucun rôle défini.</p>;
  }

  const isSystem = selected.scope === "system" && selected.name === "CEO";

  return (
    <div className="grid grid-cols-12 gap-4">
      <Card className="col-span-4 p-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] self-start">
        <p className="text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider mb-2 px-2">
          Rôles ({roles.length})
        </p>
        <ul className="space-y-1">
          {roles.map((r) => {
            const active = r.id === selectedRoleId;
            return (
              <li key={r.id}>
                <button
                  onClick={() => setSelectedRoleId(r.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    active
                      ? "bg-[var(--color-bg-tertiary)] border border-[var(--color-border-focus)]"
                      : "hover:bg-[var(--color-bg-tertiary)]/60 border border-transparent"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                      {r.name}
                    </span>
                    <Badge status={r.scope === "system" ? "inProgress" : "todo"}>
                      {r.scope === "system" ? "système" : "custom"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
                    {r.memberCount} membre{r.memberCount > 1 ? "s" : ""} · {r.permissions.length} permission
                    {r.permissions.length > 1 ? "s" : ""}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="col-span-8 p-5 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-[var(--color-text-primary)]">{selected.name}</h3>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{selected.description}</p>
            {selected.inheritsFromId && (
              <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
                Hérite de :{" "}
                <span className="text-[var(--color-text-secondary)]">
                  {roles.find((r) => r.id === selected.inheritsFromId)?.name ?? "—"}
                </span>
              </p>
            )}
          </div>
          <Button size="sm" variant="secondary" onClick={() => onDuplicate(selected.id)}>
            Dupliquer
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {Array.from(permissionsByGroup.entries()).map(([group, perms]) => (
            <div key={group}>
              <p className="text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider mb-2">
                {group}
              </p>
              <div className="space-y-1.5">
                {perms.map((p) => {
                  const enabled = selected.permissions.includes(p.key);
                  return (
                    <label
                      key={p.key}
                      className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-sm cursor-pointer transition-colors ${
                        enabled
                          ? "bg-[var(--color-bg-tertiary)]"
                          : "hover:bg-[var(--color-bg-tertiary)]/50"
                      } ${isSystem ? "opacity-60 cursor-not-allowed" : ""}`}
                    >
                      <span className="text-[var(--color-text-primary)]">{p.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        disabled={isSystem}
                        onClick={() => !isSystem && onToggle(selected.id, p.key)}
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
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {isSystem && (
          <p className="text-xs text-[var(--color-text-tertiary)] mt-4 italic">
            Le rôle CEO est verrouillé — dupliquer pour créer un rôle personnalisé.
          </p>
        )}
      </Card>
    </div>
  );
}

// ----------- Audit Tab -----------

const ACTION_COLORS: Record<string, string> = {
  "approval.approve": "#22c55e",
  "approval.reject": "#ef4444",
  "agent.hire": "#6366f1",
  "agent.fire": "#ef4444",
  "budget.update": "#f59e0b",
  "secret.rotate": "#22c55e",
  "secret.access": "#6366f1",
  "role.update": "#f59e0b",
  "login.success": "#22c55e",
  "login.failed": "#ef4444",
  "mission.create": "#6366f1",
  "mission.update": "#6366f1",
  "mission.delete": "#ef4444",
};

function AuditTab({ entries }: { entries: AuditEntry[] }) {
  const [actorType, setActorType] = useState<"all" | "agent" | "user" | "system">("all");
  const [action, setAction] = useState<"all" | AuditAction>("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (actorType !== "all" && e.actorType !== actorType) return false;
      if (action !== "all" && e.action !== action) return false;
      if (q && !(`${e.actorName} ${e.summary} ${e.entityRef}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [entries, actorType, action, search]);

  function exportCsv() {
    const header = ["timestamp", "actor_type", "actor", "action", "entity_type", "entity_ref", "summary", "ip"];
    const rows = filtered.map((e) => [
      e.createdAt,
      e.actorType,
      e.actorName,
      e.action,
      e.entityType,
      e.entityRef,
      e.summary.replace(/"/g, '""'),
      e.ipAddress ?? "",
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const uniqueActions = useMemo(
    () => Array.from(new Set(entries.map((e) => e.action))),
    [entries],
  );

  return (
    <div className="space-y-4">
      <Card className="p-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher acteur, entité, action…"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)]"
          />
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            Acteur
            <select
              value={actorType}
              onChange={(e) => setActorType(e.target.value as typeof actorType)}
              className="px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
            >
              <option value="all">Tous</option>
              <option value="agent">Agent</option>
              <option value="user">Utilisateur</option>
              <option value="system">Système</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            Action
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as typeof action)}
              className="px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]"
            >
              <option value="all">Toutes</option>
              {uniqueActions.map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABELS[a] ?? a}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" variant="secondary" onClick={exportCsv}>
            Exporter CSV
          </Button>
          <span className="text-xs text-[var(--color-text-tertiary)] tabular-nums ml-auto">
            {filtered.length} entrée{filtered.length > 1 ? "s" : ""}
          </span>
        </div>
      </Card>

      <Card className="p-0 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] overflow-hidden">
        <ul className="divide-y divide-[var(--color-border)]">
          {filtered.map((e) => {
            const expanded = expandedId === e.id;
            const color = ACTION_COLORS[e.action] ?? "#6366f1";
            return (
              <li key={e.id}>
                <button
                  onClick={() => setExpandedId(expanded ? null : e.id)}
                  className="w-full text-left px-4 py-3 hover:bg-[var(--color-bg-tertiary)]/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="shrink-0 w-2 h-8 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-[var(--color-text-primary)]">
                          {ACTION_LABELS[e.action] ?? e.action}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]">
                          {e.entityType}
                        </span>
                        <span className="text-xs text-[var(--color-text-tertiary)]">
                          {e.entityRef}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                        <span className="font-medium">{e.actorName}</span> ({e.actorType}) · {e.summary}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-[var(--color-text-tertiary)] tabular-nums">
                        {timeAgo(e.createdAt)}
                      </p>
                      {e.ipAddress && (
                        <p className="text-[10px] text-[var(--color-text-tertiary)] font-mono">
                          {e.ipAddress}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
                <AnimatePresence>
                  {expanded && e.changes && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-4 pb-3 bg-[var(--color-bg-tertiary)]/30"
                    >
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-text-tertiary)] uppercase tracking-wider">
                            <th className="text-left py-1 pr-4 font-medium">Champ</th>
                            <th className="text-left py-1 pr-4 font-medium">Avant</th>
                            <th className="text-left py-1 font-medium">Après</th>
                          </tr>
                        </thead>
                        <tbody>
                          {e.changes.map((c, i) => (
                            <tr key={i} className="border-t border-[var(--color-border)]">
                              <td className="py-1 pr-4 font-mono text-[var(--color-text-primary)]">
                                {c.field}
                              </td>
                              <td className="py-1 pr-4 text-[var(--color-text-tertiary)] font-mono">
                                {JSON.stringify(c.from)}
                              </td>
                              <td className="py-1 text-[var(--color-text-primary)] font-mono">
                                {JSON.stringify(c.to)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="px-4 py-12 text-center text-sm text-[var(--color-text-tertiary)]">
              Aucune entrée avec ces filtres.
            </li>
          )}
        </ul>
      </Card>
    </div>
  );
}

// ----------- Secrets Tab -----------

function SecretRow({
  secret,
  onReveal,
  onRotate,
  onDelete,
}: {
  secret: SecretItem;
  onReveal: (id: string) => Promise<string>;
  onRotate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);

  const expiresSoon =
    secret.expiresAt && new Date(secret.expiresAt).getTime() - Date.now() < 14 * 86_400_000;
  const expired = secret.expiresAt && new Date(secret.expiresAt).getTime() < Date.now();

  async function handleReveal() {
    setRevealing(true);
    try {
      const v = await onReveal(secret.id);
      setRevealed(v);
      setTimeout(() => setRevealed(null), 15_000);
    } finally {
      setRevealing(false);
    }
  }

  return (
    <motion.div variants={listStagger.item} layout {...cardHover}>
      <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                {secret.name}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]">
                {SECRET_KIND_LABELS[secret.kind]}
              </span>
              <span className="text-xs text-[var(--color-text-tertiary)]">{secret.scope}</span>
              {expired && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/15 text-red-500 font-medium">
                  Expiré
                </span>
              )}
              {expiresSoon && !expired && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-medium">
                  Expire bientôt
                </span>
              )}
            </div>
            <div className="mt-2 font-mono text-sm text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)] px-2 py-1 rounded inline-block">
              {revealed ?? secret.masked}
              {revealed && (
                <span className="ml-2 text-xs text-amber-500">(masqué dans 15s)</span>
              )}
            </div>
            <div className="flex items-center gap-4 mt-2 text-xs text-[var(--color-text-tertiary)]">
              <span>Créé par {secret.createdBy}</span>
              {secret.lastRotatedAt && (
                <span>Rotée {timeAgo(secret.lastRotatedAt)}</span>
              )}
              {secret.expiresAt && (
                <span>
                  Expire {timeAgo(secret.expiresAt)}
                </span>
              )}
              <span>{secret.accessCount30d} accès / 30j</span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start">
            <Button size="sm" variant="ghost" onClick={handleReveal} disabled={revealing}>
              {revealing ? "…" : revealed ? "Masquer" : "Révéler"}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onRotate(secret.id)}>
              Roter
            </Button>
            <Button size="sm" variant="danger" onClick={() => onDelete(secret.id)}>
              Supprimer
            </Button>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

function SecretsTab({
  secrets,
  onReveal,
  onRotate,
  onDelete,
}: {
  secrets: SecretItem[];
  onReveal: (id: string) => Promise<string>;
  onRotate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const stats = useMemo(() => {
    const now = Date.now();
    const total = secrets.length;
    const expired = secrets.filter((s) => s.expiresAt && new Date(s.expiresAt).getTime() < now).length;
    const soon = secrets.filter(
      (s) =>
        s.expiresAt &&
        new Date(s.expiresAt).getTime() > now &&
        new Date(s.expiresAt).getTime() - now < 14 * 86_400_000,
    ).length;
    return { total, expired, soon };
  }, [secrets]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
            Secrets gérés
          </p>
          <p className="text-2xl font-bold mt-1 tabular-nums text-[var(--color-text-primary)]">
            {stats.total}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
            Expirent sous 14j
          </p>
          <p
            className="text-2xl font-bold mt-1 tabular-nums"
            style={{ color: stats.soon > 0 ? "#f59e0b" : undefined }}
          >
            {stats.soon}
          </p>
        </Card>
        <Card className="p-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border)]">
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
            Expirés
          </p>
          <p
            className="text-2xl font-bold mt-1 tabular-nums"
            style={{ color: stats.expired > 0 ? "#ef4444" : undefined }}
          >
            {stats.expired}
          </p>
        </Card>
      </div>

      <motion.div className="space-y-2" variants={listStagger.container} initial="hidden" animate="visible">
        <AnimatePresence initial={false}>
          {secrets.map((s) => (
            <SecretRow key={s.id} secret={s} onReveal={onReveal} onRotate={onRotate} onDelete={onDelete} />
          ))}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

// ----------- Main Page -----------

export function GovernancePanelPage() {
  const gov = useGovernance(60_000);
  const [tab, setTab] = useState<Tab>("approvals");

  const counts = useMemo(() => {
    const pending = gov.approvals.filter((a) => a.status === "pending").length;
    const expiringSecrets = gov.secrets.filter(
      (s) => s.expiresAt && new Date(s.expiresAt).getTime() - Date.now() < 14 * 86_400_000,
    ).length;
    return { pending, expiringSecrets };
  }, [gov.approvals, gov.secrets]);

  if (gov.loading && gov.approvals.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <motion.div {...fadeIn} className="text-[var(--color-text-secondary)]">
          Chargement du panneau gouvernance...
        </motion.div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <motion.div className="min-h-screen bg-[var(--color-bg-primary)]" {...pageTransition}>
        <header className="sticky top-0 z-10 bg-[var(--color-bg-primary)] border-b border-[var(--color-border)] px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
                Gouvernance & Sécurité
              </h1>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                {counts.pending} approbation{counts.pending > 1 ? "s" : ""} en attente ·{" "}
                {gov.roles.length} rôle{gov.roles.length > 1 ? "s" : ""} ·{" "}
                {gov.secrets.length} secret{gov.secrets.length > 1 ? "s" : ""} · Dernière mise à jour{" "}
                {gov.lastRefresh.toLocaleTimeString("fr-FR")}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={gov.refresh}>
              Actualiser
            </Button>
          </div>
          <div className="max-w-7xl mx-auto mt-4 flex items-center gap-1">
            {(Object.keys(TAB_LABELS) as Tab[]).map((t) => {
              const active = t === tab;
              const badge =
                t === "approvals"
                  ? counts.pending
                  : t === "secrets"
                    ? counts.expiringSecrets
                    : 0;
              return (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`relative px-4 py-2 rounded-t-md text-sm font-medium transition-colors flex items-center gap-2 ${
                    active
                      ? "bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] border-t border-x border-[var(--color-border)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  <span aria-hidden className="text-base opacity-70">
                    {TAB_ICONS[t]}
                  </span>
                  {TAB_LABELS[t]}
                  {badge > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[var(--color-border-focus)] text-white text-[10px] font-semibold tabular-nums">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              {tab === "approvals" && (
                <ApprovalsTab approvals={gov.approvals} onDecide={gov.decideApproval} />
              )}
              {tab === "roles" && (
                <RolesTab
                  roles={gov.roles}
                  onToggle={gov.togglePermission}
                  onDuplicate={gov.duplicateRole}
                />
              )}
              {tab === "audit" && <AuditTab entries={gov.audit} />}
              {tab === "secrets" && (
                <SecretsTab
                  secrets={gov.secrets}
                  onReveal={gov.revealSecret}
                  onRotate={gov.rotateSecret}
                  onDelete={gov.deleteSecret}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </motion.div>
    </TooltipProvider>
  );
}
