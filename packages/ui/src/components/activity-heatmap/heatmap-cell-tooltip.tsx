import { formatDate } from "./heatmap-utils.js";

interface HeatmapCellTooltipProps {
  agentName: string;
  date: string;
  count: number;
  cost?: number;
}

export function HeatmapCellTooltip({
  agentName,
  date,
  count,
  cost,
}: HeatmapCellTooltipProps) {
  return (
    <div className="rounded-lg bg-[var(--color-bg-elevated,#1f2937)] px-3 py-2 text-xs shadow-lg">
      <div className="font-medium text-[var(--color-text-on-elevated,#fff)]">
        {agentName}
      </div>
      <div className="mt-0.5 text-[var(--color-text-secondary)]">
        {formatDate(date)}
      </div>
      <div className="mt-1 flex items-center gap-3">
        <span className="text-[var(--color-text-on-elevated,#fff)]">
          {count} action{count !== 1 ? "s" : ""}
        </span>
        {cost != null && (
          <span className="text-[var(--color-text-secondary)]">
            ${cost.toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}
