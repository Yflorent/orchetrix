import { HEATMAP_COLORS } from "./heatmap-types.js";

interface HeatmapLegendProps {
  isDark?: boolean;
}

export function HeatmapLegend({ isDark }: HeatmapLegendProps) {
  const levels = isDark ? HEATMAP_COLORS.levelsDark : HEATMAP_COLORS.levels;

  return (
    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
      <span>Moins</span>
      <div
        className="h-3 w-3 rounded-sm"
        style={{ backgroundColor: HEATMAP_COLORS.empty }}
      />
      {levels.map((color, i) => (
        <div
          key={i}
          className="h-3 w-3 rounded-sm"
          style={{ backgroundColor: color }}
        />
      ))}
      <span>Plus</span>
    </div>
  );
}
