import type { AgentStatus } from "@orchestrix/shared";

const statusConfig: Record<AgentStatus, { label: string; dotClass: string; textClass: string }> = {
  running: { label: "Actif", dotClass: "bg-emerald-500", textClass: "text-emerald-700" },
  idle: { label: "Inactif", dotClass: "bg-gray-400", textClass: "text-[var(--color-text-secondary)]" },
  paused: { label: "En pause", dotClass: "bg-amber-500", textClass: "text-amber-700" },
  error: { label: "Erreur", dotClass: "bg-red-500", textClass: "text-red-700" },
};

interface StatusBadgeProps {
  status: AgentStatus;
  lastPulseAt?: string | null;
}

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "a l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  return `il y a ${days}j`;
}

export function StatusBadge({ status, lastPulseAt }: StatusBadgeProps) {
  const config = statusConfig[status];
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-block w-2 h-2 rounded-full ${config.dotClass}`} />
      <span className={config.textClass}>
        {config.label}
        {lastPulseAt && status === "running" && (
          <span className="text-[var(--color-text-tertiary)]">
            {" — derniere action "}
            {formatRelativeTime(lastPulseAt)}
          </span>
        )}
      </span>
    </div>
  );
}
