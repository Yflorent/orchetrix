import { useState } from "react";
import { Button, Input, Badge } from "@orchestrix/ui";
import type { MissionStatus, MissionPriority, BoardSwimlane } from "@orchestrix/shared";
import { MISSION_STATUS_LABELS, MISSION_PRIORITY_LABELS, MISSION_STATUS_ORDER } from "@orchestrix/shared";

interface BoardToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  swimlane: BoardSwimlane;
  onSwimlaneChange: (value: BoardSwimlane) => void;
  visibleStatuses: MissionStatus[];
  onVisibleStatusesChange: (statuses: MissionStatus[]) => void;
  filterPriority: MissionPriority[];
  onFilterPriorityChange: (priorities: MissionPriority[]) => void;
  filterAssignee: string;
  onFilterAssigneeChange: (agentId: string) => void;
  agents: { id: string; name: string }[];
  total: number;
}

const swimlaneOptions: { value: BoardSwimlane; label: string }[] = [
  { value: "none", label: "Aucune" },
  { value: "assignee", label: "Par agent" },
  { value: "priority", label: "Par priorite" },
];

const priorities: MissionPriority[] = ["critical", "high", "medium", "low"];

export function BoardToolbar({
  search,
  onSearchChange,
  swimlane,
  onSwimlaneChange,
  visibleStatuses,
  onVisibleStatusesChange,
  filterPriority,
  onFilterPriorityChange,
  filterAssignee,
  onFilterAssigneeChange,
  agents,
  total,
}: BoardToolbarProps) {
  const [showFilters, setShowFilters] = useState(false);

  function toggleStatus(status: MissionStatus) {
    if (visibleStatuses.includes(status)) {
      if (visibleStatuses.length <= 1) return;
      onVisibleStatusesChange(visibleStatuses.filter((s) => s !== status));
    } else {
      const ordered = MISSION_STATUS_ORDER.filter(
        (s) => visibleStatuses.includes(s) || s === status,
      );
      onVisibleStatusesChange(ordered);
    }
  }

  function togglePriority(p: MissionPriority) {
    if (filterPriority.includes(p)) {
      onFilterPriorityChange(filterPriority.filter((x) => x !== p));
    } else {
      onFilterPriorityChange([...filterPriority, p]);
    }
  }

  return (
    <div className="space-y-3 px-4 pb-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-[320px]">
          <Input
            placeholder="Rechercher une mission..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-tertiary)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>

        <div className="flex items-center gap-1 bg-[var(--color-bg-tertiary)] rounded-lg p-0.5">
          {swimlaneOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => onSwimlaneChange(opt.value)}
              className={`
                px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-150
                ${swimlane === opt.value
                  ? "bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-sm"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }
              `}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowFilters(!showFilters)}
          className="text-xs"
        >
          <svg className="w-3.5 h-3.5 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path d="M3 4h18M7 8h10M10 12h4" />
          </svg>
          Filtres
          {(filterPriority.length > 0 || filterAssignee) && (
            <span className="ml-1.5 w-4 h-4 rounded-full bg-[var(--color-border-focus)] text-white text-[10px] flex items-center justify-center">
              {(filterPriority.length > 0 ? 1 : 0) + (filterAssignee ? 1 : 0)}
            </span>
          )}
        </Button>

        <span className="text-xs text-[var(--color-text-tertiary)] ml-auto">
          {total} mission{total !== 1 ? "s" : ""}
        </span>
      </div>

      {showFilters && (
        <div className="flex flex-wrap gap-4 p-3 bg-[var(--color-bg-tertiary)] rounded-lg border border-[var(--color-border)]">
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)] uppercase tracking-wider">
              Colonnes
            </span>
            <div className="flex flex-wrap gap-1">
              {MISSION_STATUS_ORDER.map((s) => (
                <button
                  key={s}
                  onClick={() => toggleStatus(s)}
                  className={`
                    text-[11px] px-2 py-1 rounded-md border transition-colors duration-100
                    ${visibleStatuses.includes(s)
                      ? "border-[var(--color-border-focus)] bg-[var(--color-border-focus)] bg-opacity-10 text-[var(--color-text-primary)]"
                      : "border-[var(--color-border)] text-[var(--color-text-tertiary)] hover:border-[var(--color-text-tertiary)]"
                    }
                  `}
                >
                  {MISSION_STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)] uppercase tracking-wider">
              Priorite
            </span>
            <div className="flex flex-wrap gap-1">
              {priorities.map((p) => (
                <button
                  key={p}
                  onClick={() => togglePriority(p)}
                  className="transition-opacity duration-100"
                  style={{ opacity: filterPriority.length === 0 || filterPriority.includes(p) ? 1 : 0.4 }}
                >
                  <Badge priority={p} className="text-[10px] cursor-pointer">
                    {MISSION_PRIORITY_LABELS[p]}
                  </Badge>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)] uppercase tracking-wider">
              Agent
            </span>
            <select
              value={filterAssignee}
              onChange={(e) => onFilterAssigneeChange(e.target.value)}
              className="text-xs px-2 py-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
            >
              <option value="">Tous</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          {(filterPriority.length > 0 || filterAssignee) && (
            <button
              onClick={() => {
                onFilterPriorityChange([]);
                onFilterAssigneeChange("");
              }}
              className="text-[11px] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] underline self-end"
            >
              Reinitialiser
            </button>
          )}
        </div>
      )}
    </div>
  );
}
