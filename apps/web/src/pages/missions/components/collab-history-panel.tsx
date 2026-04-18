import { useState } from "react";
import { Avatar, AvatarFallback } from "@orchestrix/ui";
import type { CollabChangeEntry } from "@orchestrix/shared";

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "a l'instant";
  if (mins < 60) return `il y a ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours}h`;
  return formatTime(iso);
}

const CHANGE_LABELS: Record<string, string> = {
  insert: "Ajout",
  delete: "Suppression",
  format: "Mise en forme",
};

const CHANGE_COLORS: Record<string, string> = {
  insert: "bg-emerald-500",
  delete: "bg-red-500",
  format: "bg-blue-500",
};

interface GroupedChanges {
  authorName: string;
  authorColor: string;
  authorKind: "human" | "agent";
  entries: CollabChangeEntry[];
  latestAt: string;
}

function groupChanges(entries: CollabChangeEntry[]): GroupedChanges[] {
  const groups: GroupedChanges[] = [];
  let current: GroupedChanges | null = null;

  for (const entry of entries) {
    const gap = current
      ? new Date(current.latestAt).getTime() - new Date(entry.createdAt).getTime()
      : Infinity;

    if (current && current.authorName === entry.authorName && gap < 60000) {
      current.entries.push(entry);
    } else {
      current = {
        authorName: entry.authorName,
        authorColor: entry.authorColor,
        authorKind: entry.authorKind,
        entries: [entry],
        latestAt: entry.createdAt,
      };
      groups.push(current);
    }
  }

  return groups;
}

export function CollabHistoryPanel({
  entries,
  open,
  onToggle,
}: {
  entries: CollabChangeEntry[];
  open: boolean;
  onToggle: () => void;
}) {
  const [filter, setFilter] = useState<"all" | "human" | "agent">("all");

  const filtered = filter === "all" ? entries : entries.filter((e) => e.authorKind === filter);
  const grouped = groupChanges(filtered);

  return (
    <>
      <button
        onClick={onToggle}
        className="fixed bottom-4 left-4 z-40 flex items-center gap-2 px-3 py-2 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-lg hover:bg-[var(--color-surface-hover)] transition-colors text-sm"
      >
        <span className="text-[var(--color-text-secondary)]">Historique</span>
        {entries.length > 0 && (
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[var(--color-border-focus)] text-white">
            {entries.length}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed bottom-14 left-4 z-40 w-80 h-96 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
            <span className="text-sm font-medium text-[var(--color-text-primary)]">
              Historique des modifications
            </span>
            <button
              onClick={onToggle}
              className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] text-sm"
            >
              &times;
            </button>
          </div>

          <div className="flex items-center gap-1 px-3 py-1.5 border-b border-[var(--color-border)]">
            {(["all", "human", "agent"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2 py-0.5 text-[11px] rounded-full transition-colors ${
                  filter === f
                    ? "bg-[var(--color-border-focus)] text-white"
                    : "text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-tertiary)]"
                }`}
              >
                {f === "all" ? "Tous" : f === "human" ? "Humain" : "Agent"}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {grouped.length === 0 ? (
              <p className="text-sm text-[var(--color-text-tertiary)] text-center py-8">
                Aucune modification
              </p>
            ) : (
              grouped.map((group, i) => (
                <div key={i} className="flex gap-2">
                  <Avatar className="w-6 h-6 shrink-0 mt-0.5">
                    <AvatarFallback
                      className="text-[9px] text-white font-medium"
                      style={{ backgroundColor: group.authorColor }}
                    >
                      {initials(group.authorName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-[var(--color-text-primary)] truncate">
                        {group.authorName}
                      </span>
                      {group.authorKind === "agent" && (
                        <span className="text-[9px] px-1 py-0 rounded bg-purple-500/20 text-purple-400">
                          agent
                        </span>
                      )}
                      <span className="text-[10px] text-[var(--color-text-tertiary)] ml-auto shrink-0">
                        {formatRelative(group.latestAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {Object.entries(
                        group.entries.reduce<Record<string, number>>((acc, e) => {
                          acc[e.changeType] = (acc[e.changeType] ?? 0) + 1;
                          return acc;
                        }, {}),
                      ).map(([type, count]) => (
                        <span key={type} className="flex items-center gap-1 text-[10px] text-[var(--color-text-secondary)]">
                          <span className={`w-1.5 h-1.5 rounded-full ${CHANGE_COLORS[type] ?? "bg-gray-400"}`} />
                          {count} {CHANGE_LABELS[type] ?? type}{count > 1 ? "s" : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
