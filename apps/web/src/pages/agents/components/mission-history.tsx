import { Badge } from "@orchestrix/ui";
import type { MissionHistoryEntry } from "@orchestrix/shared";

const statusLabels: Record<MissionHistoryEntry["status"], string> = {
  todo: "A faire",
  in_progress: "En cours",
  in_review: "En revue",
  done: "Termine",
  blocked: "Bloque",
  cancelled: "Annule",
};

const statusToBadge: Record<MissionHistoryEntry["status"], "todo" | "inProgress" | "inReview" | "done" | "blocked" | "cancelled"> = {
  todo: "todo",
  in_progress: "inProgress",
  in_review: "inReview",
  done: "done",
  blocked: "blocked",
  cancelled: "cancelled",
};

interface MissionHistoryProps {
  missions: MissionHistoryEntry[];
}

export function MissionHistory({ missions }: MissionHistoryProps) {
  return (
    <div>
      <h2 className="text-base font-semibold text-[var(--color-text-primary)] mb-4">
        Historique missions
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--color-border)]">
              <th className="text-left text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] px-3 py-2">
                Mission
              </th>
              <th className="text-left text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] px-3 py-2">
                Statut
              </th>
              <th className="text-left text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] px-3 py-2">
                Duree
              </th>
              <th className="text-left text-xs font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] px-3 py-2">
                Date
              </th>
            </tr>
          </thead>
          <tbody>
            {missions.map((mission) => (
              <tr
                key={mission.id}
                className="border-b border-[var(--color-bg-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
              >
                <td className="px-3 py-3 text-sm font-medium text-[var(--color-text-primary)]">
                  {mission.title}
                </td>
                <td className="px-3 py-3">
                  <Badge status={statusToBadge[mission.status]}>
                    {statusLabels[mission.status]}
                  </Badge>
                </td>
                <td className="px-3 py-3 text-sm text-[var(--color-text-secondary)]">
                  {mission.durationLabel}
                </td>
                <td className="px-3 py-3 text-sm text-[var(--color-text-secondary)]">
                  {mission.date}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
