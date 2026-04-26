import { Card, CardContent } from "@orchestrix/ui";
import type { AgentMetrics } from "@orchestrix/shared";

interface MetricCardProps {
  label: string;
  value: string;
  sub: string;
}

function MetricCard({ label, value, sub }: MetricCardProps) {
  return (
    <Card variant="stat">
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] mb-2">
          {label}
        </p>
        <p className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
          {value}
        </p>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">{sub}</p>
      </CardContent>
    </Card>
  );
}

interface MetricsRowProps {
  metrics: AgentMetrics | null | undefined;
}

const EMPTY_METRICS: AgentMetrics = {
  missionsCompleted: 0,
  missionsCompletedThisMonth: 0,
  successRate: 0,
  averageTimeHours: 0,
  averageTimeDeltaHours: 0,
  inProgress: 0,
  inProgressHighPriority: 0,
};

export function MetricsRow({ metrics }: MetricsRowProps) {
  const m = metrics ?? EMPTY_METRICS;
  const timeDelta = m.averageTimeDeltaHours;
  const timeDeltaLabel = timeDelta < 0 ? `${timeDelta}h vs mois dernier` : `+${timeDelta}h vs mois dernier`;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard
        label="Missions terminees"
        value={String(m.missionsCompleted)}
        sub={`+${m.missionsCompletedThisMonth} ce mois`}
      />
      <MetricCard
        label="Taux de reussite"
        value={`${m.successRate}%`}
        sub="Moyenne equipe: 87%"
      />
      <MetricCard
        label="Temps moyen"
        value={`${m.averageTimeHours}h`}
        sub={timeDeltaLabel}
      />
      <MetricCard
        label="En cours"
        value={String(m.inProgress)}
        sub={`${m.inProgressHighPriority} haute priorite`}
      />
    </div>
  );
}
