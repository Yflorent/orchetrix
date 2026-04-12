import type React from "react";
import type { GanttMission, GanttZoomLevel } from "@orchestrix/shared";
import {
  HEADER_HEIGHT,
  ROW_HEIGHT,
  ROW_GAP,
  dateToX,
  type TimeRange,
} from "./gantt-utils.js";

interface DependencyArrowsProps {
  missions: GanttMission[];
  range: TimeRange;
  zoom: GanttZoomLevel;
  criticalEdges: Set<string>;
  rowIndexMap: Map<string, number>;
}

export function DependencyArrows({
  missions,
  range,
  zoom,
  criticalEdges,
  rowIndexMap,
}: DependencyArrowsProps) {
  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const arrows: React.ReactElement[] = [];

  for (const mission of missions) {
    for (const dep of mission.dependencies) {
      const source = missionMap.get(dep.dependsOnId);
      if (!source) continue;

      const sourceRow = rowIndexMap.get(source.id);
      const targetRow = rowIndexMap.get(mission.id);
      if (sourceRow === undefined || targetRow === undefined) continue;

      const sourceEnd = source.dueDate
        ? dateToX(new Date(source.dueDate), range.start, zoom)
        : dateToX(new Date(), range.start, zoom) + 20;

      const targetStart = mission.startDate
        ? dateToX(new Date(mission.startDate), range.start, zoom)
        : dateToX(new Date(), range.start, zoom);

      const sourceY = HEADER_HEIGHT + sourceRow * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT / 2;
      const targetY = HEADER_HEIGHT + targetRow * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT / 2;

      const edgeKey = `${source.id}->${mission.id}`;
      const isCritical = criticalEdges.has(edgeKey);

      const midX = sourceEnd + (targetStart - sourceEnd) / 2;
      const path =
        dep.type === "finish_to_start"
          ? `M ${sourceEnd} ${sourceY} C ${midX} ${sourceY}, ${midX} ${targetY}, ${targetStart} ${targetY}`
          : dep.type === "start_to_start"
            ? (() => {
                const ss = source.startDate
                  ? dateToX(new Date(source.startDate), range.start, zoom)
                  : dateToX(new Date(), range.start, zoom);
                const midSS = Math.min(ss, targetStart) - 20;
                return `M ${ss} ${sourceY} L ${midSS} ${sourceY} L ${midSS} ${targetY} L ${targetStart} ${targetY}`;
              })()
            : `M ${sourceEnd} ${sourceY} C ${midX} ${sourceY}, ${midX} ${targetY}, ${targetStart} ${targetY}`;

      arrows.push(
        <g key={edgeKey}>
          <path
            d={path}
            fill="none"
            stroke={isCritical ? "#ef4444" : "var(--color-text-tertiary)"}
            strokeWidth={isCritical ? 2 : 1.5}
            strokeDasharray={isCritical ? "none" : "4 3"}
            opacity={isCritical ? 0.9 : 0.5}
            markerEnd={isCritical ? "url(#arrow-critical)" : "url(#arrow-default)"}
          />
        </g>
      );
    }
  }

  return (
    <g className="dependency-arrows">
      <defs>
        <marker
          id="arrow-default"
          viewBox="0 0 10 10"
          refX={8}
          refY={5}
          markerWidth={6}
          markerHeight={6}
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--color-text-tertiary)" opacity={0.5} />
        </marker>
        <marker
          id="arrow-critical"
          viewBox="0 0 10 10"
          refX={8}
          refY={5}
          markerWidth={6}
          markerHeight={6}
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" opacity={0.9} />
        </marker>
      </defs>
      {arrows}
    </g>
  );
}
