import { useMemo, useState } from "react";
import {
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
} from "recharts";
import { useWidgetData } from "../use-analytics-data.js";
import type { AnalyticsFilters } from "../types.js";
import { WidgetShell } from "./widget-shell.js";

type GroupBy = "priority" | "project" | "agent";

const GROUP_LABELS: Record<GroupBy, string> = {
  priority: "Priorité",
  project: "Projet",
  agent: "Agent",
};

const MAX_GAUGE_HOURS = 168;

interface Props {
  filters: AnalyticsFilters;
}

export function AvgTimeWidget({ filters }: Props) {
  const [groupBy, setGroupBy] = useState<GroupBy>("priority");
  const extra = useMemo(() => ({ groupBy }), [groupBy]);
  const { data, loading, usingMock } = useWidgetData("analytics.avgTime", filters, extra);

  const gaugeValue = data?.summary.overallAvgHours ?? 0;
  const gaugeData = useMemo(
    () => [
      {
        name: "avg",
        value: Math.min(gaugeValue, MAX_GAUGE_HOURS),
        fill: gaugeValue < 24 ? "#22c55e" : gaugeValue < 72 ? "#f59e0b" : "#ef4444",
      },
    ],
    [gaugeValue],
  );

  const rows = data?.data ?? [];

  return (
    <WidgetShell
      title="Temps moyen"
      subtitle={data ? `${data.summary.totalMissions} missions analysées` : undefined}
      loading={loading}
      usingMock={usingMock}
      empty={!loading && rows.length === 0}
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

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 min-h-0">
        <div className="relative flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              cx="50%"
              cy="50%"
              innerRadius="70%"
              outerRadius="100%"
              barSize={10}
              data={gaugeData}
              startAngle={90}
              endAngle={-270}
            >
              <PolarAngleAxis
                type="number"
                domain={[0, MAX_GAUGE_HOURS]}
                angleAxisId={0}
                tick={false}
              />
              <RadialBar
                background={{ fill: "var(--color-bg-tertiary)" }}
                dataKey="value"
                cornerRadius={6}
                isAnimationActive={false}
              />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
              {gaugeValue.toFixed(1)}
            </span>
            <span className="text-[10px] text-[var(--color-text-tertiary)] uppercase tracking-wider">
              heures
            </span>
          </div>
        </div>

        <div className="overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-[var(--color-bg-elevated)]">
              <tr className="text-[var(--color-text-tertiary)]">
                <th className="text-left py-1 font-medium">{GROUP_LABELS[groupBy]}</th>
                <th className="text-right py-1 font-medium">Moy</th>
                <th className="text-right py-1 font-medium">Médiane</th>
                <th className="text-right py-1 font-medium">N</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.group ?? "—"} className="border-t border-[var(--color-border)]">
                  <td className="py-1 text-[var(--color-text-primary)] truncate max-w-[10ch]">
                    {row.group ?? "—"}
                  </td>
                  <td className="py-1 text-right tabular-nums text-[var(--color-text-secondary)]">
                    {row.avgHours.toFixed(1)}h
                  </td>
                  <td className="py-1 text-right tabular-nums text-[var(--color-text-secondary)]">
                    {row.medianHours.toFixed(1)}h
                  </td>
                  <td className="py-1 text-right tabular-nums text-[var(--color-text-tertiary)]">
                    {row.count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </WidgetShell>
  );
}
