import { lazy, type ComponentType } from "react";
import type { AnalyticsFilters, WidgetSource, WidgetType } from "./types.js";

const VelocityWidget = lazy(() => import("./widgets/velocity-widget.js").then(m => ({ default: m.VelocityWidget })));
const ThroughputWidget = lazy(() => import("./widgets/throughput-widget.js").then(m => ({ default: m.ThroughputWidget })));
const AvgTimeWidget = lazy(() => import("./widgets/avg-time-widget.js").then(m => ({ default: m.AvgTimeWidget })));
const CostWidget = lazy(() => import("./widgets/cost-widget.js").then(m => ({ default: m.CostWidget })));

export interface WidgetDefinition {
  type: WidgetType;
  source: WidgetSource;
  label: string;
  description: string;
  Component: ComponentType<{ filters: AnalyticsFilters }>;
}

export const WIDGET_REGISTRY: Record<WidgetType, WidgetDefinition> = {
  velocity: {
    type: "velocity",
    source: "analytics.velocity",
    label: "Vélocité",
    description: "Missions terminées par semaine (line chart)",
    Component: VelocityWidget,
  },
  throughput: {
    type: "throughput",
    source: "analytics.throughput",
    label: "Throughput",
    description: "Missions terminées par priorité (bar chart)",
    Component: ThroughputWidget,
  },
  "avg-time": {
    type: "avg-time",
    source: "analytics.avgTime",
    label: "Temps moyen",
    description: "Durée moyenne d'exécution (gauge)",
    Component: AvgTimeWidget,
  },
  cost: {
    type: "cost",
    source: "analytics.cost",
    label: "Coûts",
    description: "Répartition des coûts (pie chart)",
    Component: CostWidget,
  },
};

export const WIDGET_TYPES: WidgetType[] = ["velocity", "throughput", "avg-time", "cost"];
