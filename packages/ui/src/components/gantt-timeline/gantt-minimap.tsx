import type { GanttMission, GanttZoomLevel } from "@orchestrix/shared";
import { STATUS_COLORS, dateToX, type TimeRange } from "./gantt-utils.js";

interface GanttMinimapProps {
  missions: GanttMission[];
  range: TimeRange;
  zoom: GanttZoomLevel;
  scrollLeft: number;
  viewportWidth: number;
  totalWidth: number;
  onScrollTo: (x: number) => void;
}

const MINIMAP_HEIGHT = 48;
const MINIMAP_PADDING = 8;

export function GanttMinimap({
  missions,
  range,
  zoom,
  scrollLeft,
  viewportWidth,
  totalWidth,
  onScrollTo,
}: GanttMinimapProps) {
  const minimapWidth = 220;
  const scale = minimapWidth / totalWidth;
  const viewboxX = scrollLeft * scale;
  const viewboxW = Math.min(viewportWidth * scale, minimapWidth - viewboxX);

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const targetScroll = (clickX / minimapWidth) * totalWidth - viewportWidth / 2;
    onScrollTo(Math.max(0, targetScroll));
  };

  return (
    <div
      className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg p-1"
      style={{ width: minimapWidth + MINIMAP_PADDING * 2 }}
    >
      <svg
        width={minimapWidth}
        height={MINIMAP_HEIGHT}
        style={{ cursor: "pointer" }}
        onClick={handleClick}
      >
        {/* Bars */}
        {missions.map((m, i) => {
          const start = m.startDate ? new Date(m.startDate) : new Date();
          const end = m.dueDate ? new Date(m.dueDate) : new Date(start.getTime() + 86400000);
          const x = dateToX(start, range.start, zoom) * scale;
          const w = Math.max((dateToX(end, range.start, zoom) - dateToX(start, range.start, zoom)) * scale, 1);
          const y = (i / missions.length) * (MINIMAP_HEIGHT - 4) + 2;

          return (
            <rect
              key={m.id}
              x={x}
              y={y}
              width={w}
              height={Math.max(2, (MINIMAP_HEIGHT - 4) / missions.length - 1)}
              fill={STATUS_COLORS[m.status]}
              opacity={0.6}
              rx={1}
            />
          );
        })}

        {/* Viewport indicator */}
        <rect
          x={viewboxX}
          y={0}
          width={viewboxW}
          height={MINIMAP_HEIGHT}
          fill="var(--color-border-focus)"
          opacity={0.15}
          stroke="var(--color-border-focus)"
          strokeWidth={1.5}
          rx={3}
        />
      </svg>
    </div>
  );
}
