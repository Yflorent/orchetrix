import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWidgetData } from "../use-analytics-data.js";
import type { AnalyticsFilters } from "../types.js";
import { WidgetShell } from "./widget-shell.js";

interface Props {
  filters: AnalyticsFilters;
}

export function VelocityWidget({ filters }: Props) {
  const { data, loading, usingMock } = useWidgetData("analytics.velocity", filters, { limit: "12" });

  const chartData = [...(data?.data ?? [])].reverse();

  return (
    <WidgetShell
      title="Vélocité hebdomadaire"
      subtitle={
        data
          ? `Moy ${data.summary.avgWeeklyVelocity.toFixed(1)} missions/sem · ${data.summary.totalWeeks} semaines`
          : undefined
      }
      loading={loading}
      usingMock={usingMock}
      empty={!loading && chartData.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis
            dataKey="week"
            tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }}
            tickLine={false}
            axisLine={false}
            unit="h"
          />
          <RTooltip
            contentStyle={{
              backgroundColor: "var(--color-bg-elevated)",
              border: "1px solid var(--color-border)",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11, color: "var(--color-text-secondary)" }} />
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="completed"
            name="Missions"
            stroke="#6366f1"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="avgCycleTimeHours"
            name="Cycle (h)"
            stroke="#22c55e"
            strokeWidth={2}
            strokeDasharray="4 3"
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}
