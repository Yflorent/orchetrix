import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWidgetData } from "../use-analytics-data.js";
import type { AnalyticsFilters } from "../types.js";
import { PRIORITY_COLORS as BASE_PRIORITY_COLORS } from "@orchestrix/shared";
import { WidgetShell } from "./widget-shell.js";

type Period = "day" | "week" | "month";

const PRIORITY_COLORS: Record<string, string> = {
  ...BASE_PRIORITY_COLORS,
  unknown: "#6b7280",
};

interface Props {
  filters: AnalyticsFilters;
}

export function ThroughputWidget({ filters }: Props) {
  const [period, setPeriod] = useState<Period>("week");
  const extra = useMemo(() => ({ period, limit: period === "day" ? "14" : "12" }), [period]);
  const { data, loading, usingMock } = useWidgetData("analytics.throughput", filters, extra);

  const chartData = [...(data?.data ?? [])].reverse().map((row) => ({
    period: row.period,
    ...row.byPriority,
  }));

  const priorityKeys = Array.from(
    new Set(chartData.flatMap((d) => Object.keys(d).filter((k) => k !== "period"))),
  );

  return (
    <WidgetShell
      title="Throughput"
      subtitle={data ? `${data.summary.totalCompleted} missions terminées` : undefined}
      loading={loading}
      usingMock={usingMock}
      empty={!loading && chartData.length === 0}
    >
      <div className="flex items-center gap-1 mb-1">
        {(["day", "week", "month"] as Period[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            aria-pressed={period === p}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
              period === p
                ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
                : "text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]"
            }`}
          >
            {p === "day" ? "Jour" : p === "week" ? "Sem" : "Mois"}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height="85%">
        <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          <XAxis
            dataKey="period"
            tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 10, fill: "var(--color-text-tertiary)" }}
            tickLine={false}
            axisLine={false}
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
          {priorityKeys.map((key) => (
            <Bar
              key={key}
              dataKey={key}
              stackId="p"
              fill={PRIORITY_COLORS[key] ?? "#8884d8"}
              isAnimationActive={false}
              radius={key === priorityKeys[priorityKeys.length - 1] ? [4, 4, 0, 0] : 0}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}
