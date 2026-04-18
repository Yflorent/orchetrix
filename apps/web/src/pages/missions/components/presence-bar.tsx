import type { CollabPresence } from "@orchestrix/shared";
import { Avatar, AvatarFallback } from "@orchestrix/ui";

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

export function PresenceBar({ presences, connected }: { presences: CollabPresence[]; connected: boolean }) {
  if (presences.length === 0 && !connected) return null;

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1">
        <span
          className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-500" : "bg-gray-400"}`}
        />
        <span className="text-xs text-[var(--color-text-tertiary)]">
          {connected ? "En direct" : "Deconnecte"}
        </span>
      </div>
      {presences.length > 0 && (
        <div className="flex -space-x-1.5">
          {presences.slice(0, 8).map((p) => (
            <div key={p.clientId} className="relative group">
              <Avatar className="w-6 h-6 ring-2 ring-[var(--color-bg-primary)]">
                <AvatarFallback
                  className="text-[9px] text-white font-medium"
                  style={{ backgroundColor: p.color }}
                >
                  {initials(p.name)}
                </AvatarFallback>
              </Avatar>
              {p.activity === "active" && (
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-[var(--color-bg-primary)]" />
              )}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-0.5 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded text-[10px] text-[var(--color-text-primary)] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                {p.name}
                {p.kind === "agent" && (
                  <span className="ml-1 text-[var(--color-text-tertiary)]">(agent)</span>
                )}
                {p.activity === "active" && (
                  <span className="ml-1 text-emerald-400">actif</span>
                )}
                {p.activity === "idle" && (
                  <span className="ml-1 text-[var(--color-text-tertiary)]">inactif</span>
                )}
              </div>
            </div>
          ))}
          {presences.length > 8 && (
            <Avatar className="w-6 h-6 ring-2 ring-[var(--color-bg-primary)]">
              <AvatarFallback className="text-[9px] bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]">
                +{presences.length - 8}
              </AvatarFallback>
            </Avatar>
          )}
        </div>
      )}
    </div>
  );
}
