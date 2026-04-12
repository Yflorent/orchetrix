import { useCallback, useRef } from "react";
import type { GanttMission, GanttZoomLevel } from "@orchestrix/shared";
import {
  ROW_HEIGHT,
  HEADER_HEIGHT,
  ROW_GAP,
  MIN_BAR_WIDTH,
  STATUS_COLORS,
  PRIORITY_BORDER,
  dateToX,
  xToDate,
  formatDate,
  type TimeRange,
} from "./gantt-utils.js";

interface GanttBarProps {
  mission: GanttMission;
  rowIndex: number;
  range: TimeRange;
  zoom: GanttZoomLevel;
  isCritical: boolean;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDateChange?: (id: string, startDate: string, dueDate: string) => void;
}

export function GanttBar({
  mission,
  rowIndex,
  range,
  zoom,
  isCritical,
  isSelected,
  onSelect,
  onDateChange,
}: GanttBarProps) {
  const barRef = useRef<SVGGElement>(null);

  const start = mission.startDate ? new Date(mission.startDate) : new Date();
  const end = mission.dueDate ? new Date(mission.dueDate) : new Date(start.getTime() + 86400000);

  const barX = dateToX(start, range.start, zoom);
  const barEndX = dateToX(end, range.start, zoom);
  const barWidth = Math.max(barEndX - barX, MIN_BAR_WIDTH);
  const barY = HEADER_HEIGHT + rowIndex * (ROW_HEIGHT + ROW_GAP) + 6;
  const barHeight = ROW_HEIGHT - 12;
  const color = STATUS_COLORS[mission.status] ?? "#9ca3af";
  const borderColor = PRIORITY_BORDER[mission.priority] ?? "transparent";

  const handleMouseDown = useCallback(
    (type: "move" | "resize-start" | "resize-end", e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      const svgEl = barRef.current?.closest("svg");
      if (!svgEl) return;
      const pt = svgEl.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(svgEl.getScreenCTM()!.inverse());

      const onMouseMove = (ev: MouseEvent) => {
        const pt2 = svgEl.createSVGPoint();
        pt2.x = ev.clientX;
        pt2.y = ev.clientY;
        const curr = pt2.matrixTransform(svgEl.getScreenCTM()!.inverse());
        const dx = curr.x - svgPt.x;

        if (!onDateChange) return;

        if (type === "resize-end") {
          const newEndX = barX + Math.max(barWidth + dx, MIN_BAR_WIDTH);
          const newEnd = xToDate(newEndX, range.start, zoom);
          onDateChange(mission.id, formatDate(start), formatDate(newEnd));
        } else if (type === "resize-start") {
          const newStartX = barX + dx;
          const newStart = xToDate(newStartX, range.start, zoom);
          onDateChange(mission.id, formatDate(newStart), formatDate(end));
        } else {
          const newStart = xToDate(barX + dx, range.start, zoom);
          const duration = end.getTime() - start.getTime();
          const newEnd = new Date(newStart.getTime() + duration);
          onDateChange(mission.id, formatDate(newStart), formatDate(newEnd));
        }
      };

      const onMouseUp = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    },
    [barX, barWidth, mission.id, range.start, zoom, start, end, onDateChange]
  );

  const handleGripWidth = 6;

  return (
    <g
      ref={barRef}
      className="gantt-bar"
      onClick={() => onSelect(mission.id)}
      style={{ cursor: "pointer" }}
    >
      {/* Bar background */}
      <rect
        x={barX}
        y={barY}
        width={barWidth}
        height={barHeight}
        rx={4}
        ry={4}
        fill={color}
        opacity={mission.status === "cancelled" ? 0.4 : 0.85}
        stroke={isSelected ? "var(--color-border-focus)" : isCritical ? "#ef4444" : borderColor}
        strokeWidth={isSelected ? 2 : isCritical ? 2 : borderColor !== "transparent" ? 1.5 : 0}
      />

      {/* Progress fill for in_progress */}
      {mission.status === "in_progress" && mission.completedAt == null && (
        <rect
          x={barX}
          y={barY}
          width={barWidth * 0.5}
          height={barHeight}
          rx={4}
          ry={4}
          fill={color}
          opacity={1}
          clipPath={`inset(0 ${barWidth * 0.5}px 0 0)`}
        />
      )}

      {/* Critical path glow */}
      {isCritical && (
        <rect
          x={barX - 2}
          y={barY - 2}
          width={barWidth + 4}
          height={barHeight + 4}
          rx={6}
          ry={6}
          fill="none"
          stroke="#ef4444"
          strokeWidth={1}
          opacity={0.3}
        />
      )}

      {/* Label */}
      {barWidth > 40 && (
        <text
          x={barX + 8}
          y={barY + barHeight / 2 + 4}
          fill="#fff"
          fontSize={11}
          fontWeight={500}
          fontFamily="Inter, sans-serif"
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          {mission.identifier}
        </text>
      )}

      {/* Resize handle - start */}
      <rect
        x={barX}
        y={barY}
        width={handleGripWidth}
        height={barHeight}
        fill="transparent"
        style={{ cursor: "ew-resize" }}
        onMouseDown={(e) => handleMouseDown("resize-start", e)}
      />

      {/* Resize handle - end */}
      <rect
        x={barX + barWidth - handleGripWidth}
        y={barY}
        width={handleGripWidth}
        height={barHeight}
        fill="transparent"
        style={{ cursor: "ew-resize" }}
        onMouseDown={(e) => handleMouseDown("resize-end", e)}
      />

      {/* Move handle - center */}
      <rect
        x={barX + handleGripWidth}
        y={barY}
        width={Math.max(barWidth - handleGripWidth * 2, 0)}
        height={barHeight}
        fill="transparent"
        style={{ cursor: "grab" }}
        onMouseDown={(e) => handleMouseDown("move", e)}
      />
    </g>
  );
}
