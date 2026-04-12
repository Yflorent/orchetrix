import type { GanttZoomLevel } from "@orchestrix/shared";
import type { TimeRange } from "./gantt-utils.js";
import { getHeaderTicks, HEADER_HEIGHT } from "./gantt-utils.js";

interface GanttHeaderProps {
  range: TimeRange;
  zoom: GanttZoomLevel;
  scrollLeft: number;
  viewportWidth: number;
}

export function GanttHeader({ range, zoom, scrollLeft, viewportWidth }: GanttHeaderProps) {
  const ticks = getHeaderTicks(range, zoom);

  const visible = ticks.filter(
    (t) => t.x + t.width >= scrollLeft && t.x <= scrollLeft + viewportWidth
  );

  return (
    <g className="gantt-header">
      <rect
        x={scrollLeft}
        y={0}
        width={viewportWidth}
        height={HEADER_HEIGHT}
        fill="var(--color-bg-elevated)"
        stroke="var(--color-border)"
        strokeWidth={1}
      />
      {visible.map((tick, i) => (
        <g key={i}>
          <line
            x1={tick.x}
            y1={0}
            x2={tick.x}
            y2={HEADER_HEIGHT}
            stroke="var(--color-border)"
            strokeWidth={tick.isMajor ? 1.5 : 0.5}
            opacity={tick.isMajor ? 0.8 : 0.4}
          />
          <text
            x={tick.x + 6}
            y={HEADER_HEIGHT / 2 + 4}
            fill="var(--color-text-secondary)"
            fontSize={11}
            fontFamily="Inter, sans-serif"
          >
            {tick.label}
          </text>
        </g>
      ))}
    </g>
  );
}
