export type TimeRange = "week" | "month" | "quarter";

export interface HeatmapCell {
  date: string;
  agentId: string;
  count: number;
  cost?: number;
}

export interface HeatmapAgent {
  id: string;
  name: string;
  avatar?: string;
  role?: string;
}

export interface PulseDetail {
  id: string;
  timestamp: string;
  action: string;
  duration?: number;
  cost?: number;
  status?: string;
}

export interface ActivityHeatmapProps {
  agents: HeatmapAgent[];
  cells: HeatmapCell[];
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  onCellClick?: (agentId: string, date: string) => void;
  selectedCell?: { agentId: string; date: string } | null;
  pulseDetails?: PulseDetail[];
  pulseDetailsLoading?: boolean;
  className?: string;
}

export const HEATMAP_COLORS = {
  empty: "var(--color-bg-tertiary)",
  levels: [
    "#d1fae5",
    "#6ee7b7",
    "#34d399",
    "#10b981",
    "#059669",
  ],
  levelsDark: [
    "#064e3b",
    "#065f46",
    "#047857",
    "#059669",
    "#10b981",
  ],
} as const;
