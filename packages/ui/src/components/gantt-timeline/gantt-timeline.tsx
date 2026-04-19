import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import type { GanttMission, GanttZoomLevel, GanttGroupBy } from "@orchestrix/shared";
import {
  getTimeRange,
  getTimelineWidth,
  dateToX,
  getPixelsPerDay,
  computeCriticalPath,
  groupMissions,
  ROW_HEIGHT,
  ROW_GAP,
  HEADER_HEIGHT,
} from "./gantt-utils.js";
import { GanttHeader } from "./gantt-header.js";
import { GanttBar } from "./gantt-bar.js";
import { DependencyArrows } from "./dependency-arrows.js";
import { GanttSidebar } from "./gantt-sidebar.js";
import { GanttMinimap } from "./gantt-minimap.js";
import { GanttToolbar } from "./gantt-toolbar.js";

export interface GanttTimelineProps {
  missions: GanttMission[];
  onMissionSelect?: (id: string) => void;
  onDateChange?: (id: string, startDate: string, dueDate: string) => void;
}

export function GanttTimeline({ missions, onMissionSelect, onDateChange }: GanttTimelineProps) {
  const [zoom, setZoom] = useState<GanttZoomLevel>("week");
  const [groupBy, setGroupBy] = useState<GanttGroupBy>("none");
  const [showCriticalPath, setShowCriticalPath] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const range = useMemo(() => getTimeRange(missions), [missions]);
  const totalWidth = useMemo(() => getTimelineWidth(range, zoom), [range, zoom]);
  const groups = useMemo(() => groupMissions(missions, groupBy), [missions, groupBy]);
  const criticalPath = useMemo(
    () => (showCriticalPath ? computeCriticalPath(missions) : { criticalIds: new Set<string>(), criticalEdges: new Set<string>() }),
    [missions, showCriticalPath]
  );

  const flatMissions = useMemo(() => groups.flatMap((g) => g.missions), [groups]);
  const rowIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    let idx = 0;
    for (const group of groups) {
      for (const m of group.missions) {
        map.set(m.id, idx++);
      }
    }
    return map;
  }, [groups]);

  const totalRows = flatMissions.length;
  const svgHeight = HEADER_HEIGHT + totalRows * (ROW_HEIGHT + ROW_GAP) + 20;
  const viewportWidth = scrollRef.current?.clientWidth ?? 800;

  const handleSelect = useCallback(
    (id: string) => {
      setSelectedId((prev) => (prev === id ? null : id));
      onMissionSelect?.(id);
    },
    [onMissionSelect]
  );

  const scrollToToday = useCallback(() => {
    const todayX = dateToX(new Date(), range.start, zoom);
    const container = scrollRef.current;
    if (container) {
      container.scrollLeft = todayX - container.clientWidth / 2;
    }
  }, [range, zoom]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          setZoom((z) => (z === "month" ? "week" : z === "week" ? "day" : z));
        } else {
          setZoom((z) => (z === "day" ? "week" : z === "week" ? "month" : z));
        }
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const handleScroll = useCallback(() => {
    if (scrollRef.current) {
      setScrollLeft(scrollRef.current.scrollLeft);
    }
  }, []);

  const handleMinimapScroll = useCallback((x: number) => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = x;
    }
  }, []);

  useEffect(() => {
    scrollToToday();
  }, [scrollToToday]);

  const todayX = dateToX(new Date(), range.start, zoom);

  return (
    <div className="flex flex-col h-full bg-[var(--color-bg-primary)] rounded-lg border border-[var(--color-border)] overflow-hidden">
      <GanttToolbar
        zoom={zoom}
        groupBy={groupBy}
        showCriticalPath={showCriticalPath}
        onZoomChange={setZoom}
        onGroupByChange={setGroupBy}
        onToggleCriticalPath={() => setShowCriticalPath((v) => !v)}
        onTodayClick={scrollToToday}
      />

      <div className="flex flex-1 overflow-hidden">
        <GanttSidebar
          groups={groups}
          selectedId={selectedId}
          onSelect={handleSelect}
          criticalIds={criticalPath.criticalIds}
        />

        <div
          ref={scrollRef}
          className="flex-1 overflow-auto"
          onScroll={handleScroll}
        >
          <svg
            width={totalWidth}
            height={svgHeight}
            className="select-none"
          >
            {/* Grid lines */}
            <g className="gantt-grid">
              {Array.from({ length: totalRows }, (_, i) => {
                const y = HEADER_HEIGHT + i * (ROW_HEIGHT + ROW_GAP);
                return (
                  <rect
                    key={i}
                    x={0}
                    y={y}
                    width={totalWidth}
                    height={ROW_HEIGHT}
                    fill={i % 2 === 0 ? "var(--color-surface)" : "var(--color-bg-secondary)"}
                    opacity={0.5}
                  />
                );
              })}
            </g>

            {/* Vertical grid lines (day markers) */}
            <g className="gantt-day-lines" opacity={0.15}>
              {zoom === "day" &&
                Array.from({ length: Math.ceil(totalWidth / getPixelsPerDay(zoom)) }, (_, i) => {
                  const x = i * getPixelsPerDay(zoom);
                  return (
                    <line
                      key={i}
                      x1={x}
                      y1={HEADER_HEIGHT}
                      x2={x}
                      y2={svgHeight}
                      stroke="var(--color-border)"
                      strokeWidth={0.5}
                    />
                  );
                })}
            </g>

            {/* Header */}
            <GanttHeader
              range={range}
              zoom={zoom}
              scrollLeft={scrollLeft}
              viewportWidth={viewportWidth}
            />

            {/* Today marker */}
            <g className="today-marker">
              <line
                x1={todayX}
                y1={0}
                x2={todayX}
                y2={svgHeight}
                stroke="#ef4444"
                strokeWidth={2}
                strokeDasharray="4 2"
                opacity={0.7}
              />
              <polygon
                points={`${todayX - 5},0 ${todayX + 5},0 ${todayX},8`}
                fill="#ef4444"
                opacity={0.8}
              />
            </g>

            {/* Dependency arrows */}
            <DependencyArrows
              missions={flatMissions}
              range={range}
              zoom={zoom}
              criticalEdges={criticalPath.criticalEdges}
              rowIndexMap={rowIndexMap}
            />

            {/* Bars */}
            {flatMissions.map((mission) => {
              const rowIndex = rowIndexMap.get(mission.id) ?? 0;
              return (
                <GanttBar
                  key={mission.id}
                  mission={mission}
                  rowIndex={rowIndex}
                  range={range}
                  zoom={zoom}
                  isCritical={criticalPath.criticalIds.has(mission.id)}
                  isSelected={selectedId === mission.id}
                  onSelect={handleSelect}
                  onDateChange={onDateChange}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Footer with minimap */}
      <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
        <div className="text-xs text-[var(--color-text-tertiary)]">
          {missions.length} mission{missions.length !== 1 ? "s" : ""}
          {showCriticalPath && criticalPath.criticalIds.size > 0 && (
            <span className="ml-2 text-red-500">
              {criticalPath.criticalIds.size} sur le chemin critique
            </span>
          )}
        </div>
        <GanttMinimap
          missions={flatMissions}
          range={range}
          zoom={zoom}
          scrollLeft={scrollLeft}
          viewportWidth={viewportWidth}
          totalWidth={totalWidth}
          onScrollTo={handleMinimapScroll}
        />
      </div>
    </div>
  );
}
