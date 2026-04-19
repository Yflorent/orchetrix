import { useMemo, useState } from "react";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
} from "recharts";
import { useWidgetData } from "../use-analytics-data.js";
import type { AnalyticsFilters } from "../types.js";
import { WidgetShell } from "./widget-shell.js";

type GroupBy = "goal" | "project" | "agent";

const GROUP_LABELS: Record<GroupBy, string> = {
  goal: "Objectif",
  project: "Projet",
  agent: "Agent",
};

const CHART_COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899", "#8b5cf6"];

function formatEuros(cents: number): string {
  return `${(cents / 100).toFixed(2)} €`;
}

interface Props {
  filters: AnalyticsFilters;
}

export function CostWidget({ filters }: Props) {
  const [groupBy, setGroupBy] = useState<GroupBy>("project");
  const extra = useMemo(() => ({ groupBy }), [groupBy]);
  const { data, loading, usingMock } = useWidgetData("analytics.cost", filters, extra);

  const pieData = useMemo(
    () =>
      (data?.data ?? []).map((row, i) => ({
        name: row.group ?? "—",
        value: row.totalCostCents,
        fill: CHART_COLORS[i % CHART_COLORS.length],
      })),
    [data],
  );

  const total = data?.summary.totalCostCents ?? 0;

  return (
    <WidgetShell
      title="Coûts"
      subtitle={
        data
          ? `${formatEuros(total)} · ${data.summary.totalPulses} pulses`
          : undefined
      }
      loading={loading}
      usingMock={usingMock}
      empty={!loading && pieData.length === 0}
    >
      <div className="flex items-center gap-1 mb-1">
        {(Object.keys(GROUP_LABELS) as GroupBy[]).map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGroupBy(g)}
            aria-pressed={groupBy === g}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
              groupBy === g
                ? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
                : "text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]"
            }`}
          >
            {GROUP_LABELS[g]}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height="85%">
        <PieChart>
          <Pie
            data={pieData}
            cx="50%"
            cy="50%"
            innerRadius="48%"
            outerRadius="78%"
            paddingAngle={2}
            dataKey="value"
            nameKey="name"
            isAnimationActive={false}
          >
            {pieData.map((slice) => (
              <Cell key={slice.name} fill={slice.fill} />
            ))}
          </Pie>
          <RTooltip
            contentStyle={{
              backgroundColor: "var(--color-bg-elevated)",
              border: "1px solid var(--color-border)",
              borderRadius: 8,
              fontSize: 12,
            }}
            formatter={(v) => [formatEuros(Number(v ?? 0)), "Coût"]}
          />
          <Legend
            wrapperStyle={{ fontSize: 11, color: "var(--color-text-secondary)" }}
            layout="vertical"
            verticalAlign="middle"
            align="right"
          />
        </PieChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}
