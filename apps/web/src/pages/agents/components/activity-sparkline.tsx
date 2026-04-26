import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../lib/api.js";
import { useCurrentOrgId } from "../../../lib/org-context.js";

interface ActivityResponse {
  data: { date: string; count: number }[];
}

export function ActivitySparkline({ agentId }: { agentId?: string }) {
  const orgId = useCurrentOrgId();
  const { data } = useQuery({
    queryKey: ["agent-activity-sparkline", orgId, agentId],
    queryFn: () =>
      apiFetch<ActivityResponse>(
        `/api/v1/organisations/${orgId}/analytics/agent-activity?agentId=${agentId ?? ""}`,
      ).catch(() => ({ data: [] })),
  });

  const points = data?.data ?? [];
  const maxCount = Math.max(...points.map((p) => p.count), 1);
  const values = points.map((p) => Math.round((p.count / maxCount) * 100));
  const totalActions = points.reduce((s, p) => s + p.count, 0);
  const peak = points.length > 0
    ? points.reduce((best, p) => (p.count > best.count ? p : best))
    : null;

  return (
    <div>
      <h2 className="text-base font-semibold text-[var(--color-text-primary)] mb-4">
        Activite ({values.length} derniers jours)
      </h2>
      <div className="flex items-end gap-0.5 h-10 mb-4">
        {values.map((value, i) => (
          <div
            key={i}
            className={`w-1 rounded-t ${value >= 70 ? "bg-indigo-500" : "bg-indigo-200"}`}
            style={{ height: `${value}%` }}
          />
        ))}
      </div>
      <p className="text-sm text-[var(--color-text-secondary)]">
        {totalActions} actions{peak ? ` — pic le ${new Date(peak.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} (${peak.count} actions)` : ""}
      </p>
    </div>
  );
}
