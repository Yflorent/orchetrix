import type { GanttZoomLevel, GanttGroupBy } from "@orchestrix/shared";

interface GanttToolbarProps {
  zoom: GanttZoomLevel;
  groupBy: GanttGroupBy;
  showCriticalPath: boolean;
  onZoomChange: (zoom: GanttZoomLevel) => void;
  onGroupByChange: (groupBy: GanttGroupBy) => void;
  onToggleCriticalPath: () => void;
  onTodayClick: () => void;
}

const ZOOM_OPTIONS: { value: GanttZoomLevel; label: string }[] = [
  { value: "day", label: "Jour" },
  { value: "week", label: "Semaine" },
  { value: "month", label: "Mois" },
];

const GROUP_OPTIONS: { value: GanttGroupBy; label: string }[] = [
  { value: "none", label: "Aucun" },
  { value: "objectif", label: "Objectif" },
  { value: "agent", label: "Agent" },
  { value: "project", label: "Projet" },
];

export function GanttToolbar({
  zoom,
  groupBy,
  showCriticalPath,
  onZoomChange,
  onGroupByChange,
  onToggleCriticalPath,
  onTodayClick,
}: GanttToolbarProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
      {/* Zoom controls */}
      <div className="flex items-center gap-1">
        <span className="text-xs text-[var(--color-text-tertiary)] mr-1">Zoom</span>
        <div className="flex rounded-md border border-[var(--color-border)] overflow-hidden">
          {ZOOM_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => onZoomChange(opt.value)}
              className={`px-3 py-1 text-xs transition-colors ${
                zoom === opt.value
                  ? "bg-[var(--color-border-focus)] text-white"
                  : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Group by */}
      <div className="flex items-center gap-1">
        <span className="text-xs text-[var(--color-text-tertiary)] mr-1">Grouper</span>
        <select
          value={groupBy}
          onChange={(e) => onGroupByChange(e.target.value as GanttGroupBy)}
          className="text-xs px-2 py-1 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
        >
          {GROUP_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Separator */}
      <div className="w-px h-5 bg-[var(--color-border)]" />

      {/* Critical path toggle */}
      <button
        onClick={onToggleCriticalPath}
        className={`flex items-center gap-1.5 px-3 py-1 text-xs rounded transition-colors ${
          showCriticalPath
            ? "bg-red-500/10 text-red-500 border border-red-500/30"
            : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
        }`}
      >
        <svg width={12} height={12} viewBox="0 0 12 12" fill="none">
          <path
            d="M1 6h2l1.5-3 2 6 1.5-3H10"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Chemin critique
      </button>

      {/* Today button */}
      <button
        onClick={onTodayClick}
        className="px-3 py-1 text-xs rounded bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] transition-colors"
      >
        Aujourd'hui
      </button>

      {/* Legend */}
      <div className="ml-auto flex items-center gap-3">
        {[
          { label: "A faire", color: "#60a5fa" },
          { label: "En cours", color: "#f59e0b" },
          { label: "Termine", color: "#34d399" },
          { label: "Bloque", color: "#ef4444" },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-1">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-[10px] text-[var(--color-text-tertiary)]">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
