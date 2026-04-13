import { type TimeRange } from "./heatmap-types.js";
import { cn } from "../../lib/cn.js";

interface HeatmapToolbarProps {
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
}

const ranges: { value: TimeRange; label: string }[] = [
  { value: "week", label: "Semaine" },
  { value: "month", label: "Mois" },
  { value: "quarter", label: "Trimestre" },
];

export function HeatmapToolbar({
  timeRange,
  onTimeRangeChange,
}: HeatmapToolbarProps) {
  return (
    <div className="flex items-center gap-1 rounded-lg bg-[var(--color-bg-tertiary)] p-1">
      {ranges.map((r) => (
        <button
          key={r.value}
          onClick={() => onTimeRangeChange(r.value)}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-150",
            timeRange === r.value
              ? "bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-sm"
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
