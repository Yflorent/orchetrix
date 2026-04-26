import { Avatar, AvatarFallback } from "@orchestrix/ui";
import type { AgentDetail } from "@orchestrix/shared";
import { StatusBadge } from "./status-badge.js";

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

interface ProfileHeaderProps {
  agent: AgentDetail;
}

export function ProfileHeader({ agent }: ProfileHeaderProps) {
  const tags = agent.capabilitiesSummary?.split(",").map((s) => s.trim()) ?? [];

  return (
    <div className="flex flex-col sm:flex-row gap-6 items-start pb-6 border-b border-[var(--color-border)]">
      <Avatar size="xl">
        <AvatarFallback className="text-2xl font-bold bg-indigo-100 text-indigo-600">
          {agent.icon ?? getInitials(agent.name)}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
          {agent.name}
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
          {agent.title ?? agent.role}
        </p>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3">
          <StatusBadge status={agent.status} lastPulseAt={agent.lastPulseAt} />
        </div>
      </div>

      <div className="flex gap-2 shrink-0">
        <button className="px-4 py-2 rounded-lg text-sm font-medium border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)] hover:border-[var(--color-border-hover)] transition-colors">
          Configurer
        </button>
        <button className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-colors">
          Assigner mission
        </button>
      </div>
    </div>
  );
}
