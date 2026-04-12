import type { AgentCapability } from "@orchestrix/shared";

interface CapabilitiesListProps {
  capabilities: AgentCapability[];
}

function LevelDots({ level, max = 5 }: { level: number; max?: number }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          className={`inline-block w-2 h-2 rounded-full ${
            i < level ? "bg-indigo-500" : "bg-[var(--color-bg-tertiary)]"
          }`}
        />
      ))}
    </div>
  );
}

export function CapabilitiesList({ capabilities }: CapabilitiesListProps) {
  return (
    <div>
      <h2 className="text-base font-semibold text-[var(--color-text-primary)] mb-4">
        Capacites
      </h2>
      <div className="flex flex-col gap-2">
        {capabilities.map((cap) => (
          <div
            key={cap.id}
            className="flex items-center justify-between px-4 py-3 border border-[var(--color-border)] rounded-lg"
          >
            <span className="text-sm font-medium text-[var(--color-text-primary)]">
              {cap.name}
            </span>
            <LevelDots level={cap.level} />
          </div>
        ))}
      </div>
    </div>
  );
}
