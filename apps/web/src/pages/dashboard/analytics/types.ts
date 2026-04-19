export type WidgetType = "velocity" | "throughput" | "avg-time" | "cost";

export type WidgetSource =
  | "analytics.velocity"
  | "analytics.throughput"
  | "analytics.avgTime"
  | "analytics.cost";

export type WidgetSize = "small" | "medium" | "large";

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  size: WidgetSize;
}

export interface DashboardLayout {
  version: number;
  widgets: WidgetInstance[];
  updatedAt: string;
}

export type PeriodPreset = "7d" | "14d" | "30d" | "90d";

export interface AnalyticsFilters {
  period: PeriodPreset;
  projectId: string | null;
  teamId: string | null;
}

export interface VelocityPoint {
  week: string;
  completed: number;
  avgCycleTimeHours: number;
}

export interface VelocityResponse {
  data: VelocityPoint[];
  summary: { avgWeeklyVelocity: number; totalWeeks: number };
}

export interface ThroughputPoint {
  period: string;
  completed: number;
  byPriority: Record<string, number>;
}

export interface ThroughputResponse {
  data: ThroughputPoint[];
  summary: { totalCompleted: number };
}

export interface AvgTimeRow {
  group: string | null;
  groupBy: string;
  count: number;
  avgHours: number;
  minHours: number;
  maxHours: number;
  medianHours: number;
}

export interface AvgTimeResponse {
  data: AvgTimeRow[];
  summary: { totalMissions: number; overallAvgHours: number };
}

export interface CostRow {
  group: string | null;
  groupBy: string;
  totalCostCents: number;
  totalTokensIn: number;
  totalTokensOut: number;
  pulseCount: number;
}

export interface CostResponse {
  data: CostRow[];
  summary: {
    totalCostCents: number;
    totalTokensIn: number;
    totalTokensOut: number;
    totalPulses: number;
  };
}

export interface ProjectOption {
  id: string;
  name: string;
}

export interface TeamOption {
  id: string;
  name: string;
}
