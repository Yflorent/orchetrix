import { useMemo, useState, useCallback, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import {
  type ActivityHeatmapProps,
  type HeatmapAgent,
  HEATMAP_COLORS,
} from "./heatmap-types.js";
import {
  getDateRange,
  buildCellMap,
  buildCostMap,
  getMaxCount,
  getColorLevel,
  getWeekLabels,
} from "./heatmap-utils.js";
import { HeatmapToolbar } from "./heatmap-toolbar.js";
import { HeatmapLegend } from "./heatmap-legend.js";
import { HeatmapCellTooltip } from "./heatmap-cell-tooltip.js";
import { PulseDetailPanel } from "./pulse-detail-panel.js";
import { cn } from "../../lib/cn.js";

const CELL_SIZE = 14;
const CELL_GAP = 3;
const ROW_HEIGHT = CELL_SIZE + CELL_GAP;
const AGENT_COL_WIDTH = 160;

export function ActivityHeatmap({
  agents,
  cells,
  timeRange,
  onTimeRangeChange,
  onCellClick,
  selectedCell,
  pulseDetails,
  pulseDetailsLoading,
  className,
}: ActivityHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<{
    agentId: string;
    date: string;
    x: number;
    y: number;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const dates = useMemo(() => getDateRange(timeRange), [timeRange]);
  const cellMap = useMemo(() => buildCellMap(cells), [cells]);
  const costMap = useMemo(() => buildCostMap(cells), [cells]);
  const maxCount = useMemo(() => getMaxCount(cells), [cells]);
  const weekLabels = useMemo(() => getWeekLabels(dates), [dates]);

  const isDark =
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-theme") === "dark";
  const levels = isDark ? HEATMAP_COLORS.levelsDark : HEATMAP_COLORS.levels;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [timeRange]);

  const getCellColor = useCallback(
    (agentId: string, date: string): string => {
      const count = cellMap.get(`${agentId}:${date}`) ?? 0;
      const level = getColorLevel(count, maxCount);
      return level < 0 ? HEATMAP_COLORS.empty : (levels[level] ?? HEATMAP_COLORS.empty);
    },
    [cellMap, maxCount, levels]
  );

  const handleCellHover = useCallback(
    (agentId: string, date: string, e: React.MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setHoveredCell({
        agentId,
        date,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    },
    []
  );

  const handleCellLeave = useCallback(() => {
    setHoveredCell(null);
  }, []);

  const handleCellClick = useCallback(
    (agentId: string, date: string) => {
      onCellClick?.(agentId, date);
    },
    [onCellClick]
  );

  const gridWidth = dates.length * (CELL_SIZE + CELL_GAP);

  const selectedAgent = selectedCell
    ? agents.find((a) => a.id === selectedCell.agentId)
    : null;

  const hoveredAgent = hoveredCell
    ? agents.find((a) => a.id === hoveredCell.agentId)
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      ref={containerRef}
      className={cn("relative", className)}
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Activite des agents
        </h3>
        <div className="flex items-center gap-4">
          <HeatmapLegend isDark={isDark} />
          <HeatmapToolbar
            timeRange={timeRange}
            onTimeRangeChange={onTimeRangeChange}
          />
        </div>
      </div>

      <div className="flex">
        {/* Agent names column */}
        <div
          className="shrink-0 pt-6"
          style={{ width: AGENT_COL_WIDTH }}
        >
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="flex items-center gap-2 pr-3"
              style={{ height: ROW_HEIGHT }}
            >
              <AgentAvatar agent={agent} />
              <span className="truncate text-xs text-[var(--color-text-secondary)]">
                {agent.name}
              </span>
            </div>
          ))}
        </div>

        {/* Grid area with horizontal scroll */}
        <div
          ref={scrollRef}
          className="overflow-x-auto overflow-y-hidden"
        >
          {/* Date labels */}
          <div
            className="relative mb-1"
            style={{ width: gridWidth, height: 18 }}
          >
            {weekLabels.map(({ label, index }) => (
              <span
                key={index}
                className="absolute top-0 text-[10px] text-[var(--color-text-tertiary)]"
                style={{ left: index * (CELL_SIZE + CELL_GAP) }}
              >
                {label}
              </span>
            ))}
          </div>

          {/* Heatmap grid */}
          <div style={{ width: gridWidth }}>
            {agents.map((agent, rowIdx) => (
              <motion.div
                key={agent.id}
                className="flex gap-px"
                style={{ height: ROW_HEIGHT }}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: rowIdx * 0.03, duration: 0.15 }}
              >
                {dates.map((date) => {
                  const isSelected =
                    selectedCell?.agentId === agent.id &&
                    selectedCell?.date === date;
                  return (
                    <div
                      key={date}
                      className={cn(
                        "cursor-pointer rounded-sm transition-all duration-100",
                        isSelected && "ring-2 ring-[var(--color-border-focus)] ring-offset-1"
                      )}
                      style={{
                        width: CELL_SIZE,
                        height: CELL_SIZE,
                        backgroundColor: getCellColor(agent.id, date),
                        marginRight: CELL_GAP - 1,
                      }}
                      onMouseEnter={(e) => handleCellHover(agent.id, date, e)}
                      onMouseLeave={handleCellLeave}
                      onClick={() => handleCellClick(agent.id, date)}
                    />
                  );
                })}
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Tooltip */}
      {hoveredCell && hoveredAgent && (
        <div
          className="pointer-events-none absolute z-50"
          style={{
            left: hoveredCell.x + 12,
            top: hoveredCell.y - 8,
          }}
        >
          <HeatmapCellTooltip
            agentName={hoveredAgent.name}
            date={hoveredCell.date}
            count={cellMap.get(`${hoveredCell.agentId}:${hoveredCell.date}`) ?? 0}
            cost={costMap.get(`${hoveredCell.agentId}:${hoveredCell.date}`)}
          />
        </div>
      )}

      {/* Pulse detail panel */}
      {selectedCell && selectedAgent && (
        <div className="mt-4">
          <PulseDetailPanel
            agentName={selectedAgent.name}
            date={selectedCell.date}
            pulses={pulseDetails ?? []}
            loading={pulseDetailsLoading}
            onClose={() => onCellClick?.(selectedCell.agentId, selectedCell.date)}
          />
        </div>
      )}
    </motion.div>
  );
}

function AgentAvatar({ agent }: { agent: HeatmapAgent }) {
  const initials = agent.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg-tertiary)] text-[8px] font-semibold text-[var(--color-text-secondary)]">
      {agent.avatar ? (
        <img
          src={agent.avatar}
          alt={agent.name}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        initials
      )}
    </div>
  );
}
