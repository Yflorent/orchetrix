import { ROW_HEIGHT, ROW_GAP, STATUS_COLORS, SIDEBAR_WIDTH } from "./gantt-utils.js";
import type { GanttGroup } from "./gantt-utils.js";

interface GanttSidebarProps {
  groups: GanttGroup[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  criticalIds: Set<string>;
}

const GROUP_HEADER_HEIGHT = 32;

export function GanttSidebar({ groups, selectedId, onSelect, criticalIds }: GanttSidebarProps) {
  let rowOffset = 0;

  return (
    <div
      className="shrink-0 overflow-y-auto border-r border-[var(--color-border)]"
      style={{ width: SIDEBAR_WIDTH }}
    >
      {groups.map((group) => {
        const items = group.missions.map((mission) => {
          return { mission };
        });
        rowOffset += group.missions.length;

        return (
          <div key={group.key}>
            {groups.length > 1 && (
              <div
                className="sticky top-0 z-10 flex items-center gap-2 px-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)] bg-[var(--color-bg-tertiary)] border-b border-[var(--color-border)]"
                style={{ height: GROUP_HEADER_HEIGHT }}
              >
                {group.label}
                <span className="ml-auto text-[10px] font-normal">
                  {group.missions.length}
                </span>
              </div>
            )}
            {items.map(({ mission }) => (
              <div
                key={mission.id}
                className={`flex items-center gap-2 px-3 text-sm cursor-pointer transition-colors ${
                  selectedId === mission.id
                    ? "bg-[var(--color-surface-active)]"
                    : "hover:bg-[var(--color-surface-hover)]"
                }`}
                style={{ height: ROW_HEIGHT + ROW_GAP }}
                onClick={() => onSelect(mission.id)}
              >
                <span
                  className="shrink-0 w-2 h-2 rounded-full"
                  style={{ backgroundColor: STATUS_COLORS[mission.status] }}
                />
                <span className="text-[var(--color-text-tertiary)] text-xs shrink-0">
                  {mission.identifier}
                </span>
                <span
                  className={`truncate ${
                    criticalIds.has(mission.id)
                      ? "text-red-500 font-medium"
                      : "text-[var(--color-text-primary)]"
                  }`}
                >
                  {mission.title}
                </span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export { GROUP_HEADER_HEIGHT };
