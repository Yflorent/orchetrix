import { Avatar, AvatarFallback } from "@orchestrix/ui";
import type { AgentHierarchy, Agent } from "@orchestrix/shared";
import { Link } from "react-router";

type AgentSummary = Pick<Agent, "id" | "name" | "title" | "role" | "icon" | "status">;

function AgentLink({ agent }: { agent: AgentSummary }) {
  const initials = agent.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <Link
      to={`/agents/${agent.id}`}
      className="flex items-center gap-3 px-4 py-3 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] transition-colors"
    >
      <Avatar size="sm">
        <AvatarFallback className="text-xs bg-indigo-100 text-indigo-600">
          {agent.icon ?? initials}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
          {agent.name}
        </p>
        <p className="text-xs text-[var(--color-text-tertiary)] truncate">
          {agent.title ?? agent.role}
        </p>
      </div>
      <span
        className={`ml-auto w-2 h-2 rounded-full shrink-0 ${
          agent.status === "running" ? "bg-emerald-500" : "bg-gray-400"
        }`}
      />
    </Link>
  );
}

interface HierarchySectionProps {
  hierarchy: AgentHierarchy;
}

export function HierarchySection({ hierarchy }: HierarchySectionProps) {
  return (
    <div>
      <h2 className="text-base font-semibold text-[var(--color-text-primary)] mb-4">
        Hierarchie
      </h2>

      {hierarchy.manager && (
        <div className="mb-3">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] mb-2">
            Manager
          </p>
          <AgentLink agent={hierarchy.manager} />
        </div>
      )}

      {hierarchy.subordinates.length > 0 && (
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] mb-2">
            Subordonnes ({hierarchy.subordinates.length})
          </p>
          <div className="flex flex-col gap-2">
            {hierarchy.subordinates.map((sub) => (
              <AgentLink key={sub.id} agent={sub} />
            ))}
          </div>
        </div>
      )}

      {!hierarchy.manager && hierarchy.subordinates.length === 0 && (
        <p className="text-sm text-[var(--color-text-tertiary)] italic">
          Aucune relation hierarchique
        </p>
      )}
    </div>
  );
}
