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
        <p className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
          {value}
        </p>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">{sub}</p>
      </CardContent>
    </Card>
  );
}

interface MetricsRowProps {
  metrics: AgentMetrics;
}

export function MetricsRow({ metrics }: MetricsRowProps) {
  const timeDelta = metrics.averageTimeDeltaHours;
  const timeDeltaLabel = timeDelta < 0 ? `${timeDelta}h vs mois dernier` : `+${timeDelta}h vs mois dernier`;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard
        label="Missions terminees"
        value={String(metrics.missionsCompleted)}
        sub={`+${metrics.missionsCompletedThisMonth} ce mois`}
      />
      <MetricCard
        label="Taux de reussite"
        value={`${metrics.successRate}%`}
        sub="Moyenne equipe: 87%"
      />
      <MetricCard
        label="Temps moyen"
        value={`${metrics.averageTimeHours}h`}
        sub={timeDeltaLabel}
      />
      <MetricCard
        label="En cours"
        value={String(metrics.inProgress)}
        sub={`${metrics.inProgressHighPriority} haute priorite`}
      />
    </div>
  );
}
