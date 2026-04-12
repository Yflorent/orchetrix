import { motion } from "framer-motion";
import { Avatar, AvatarFallback, Badge } from "@orchestrix/ui";
import type { MissionListItem, MissionStatus, BoardSwimlane, MissionPriority } from "@orchestrix/shared";
import { MISSION_PRIORITY_LABELS } from "@orchestrix/shared";
import { BoardColumn } from "./board-column.js";

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

interface SwimlaneGroup {
  key: string;
  label: string;
  missions: MissionListItem[];
}

function groupByAssignee(missions: MissionListItem[]): SwimlaneGroup[] {
  const map = new Map<string, MissionListItem[]>();
  const unassigned: MissionListItem[] = [];

  for (const m of missions) {
    if (!m.assigneeAgent) {
      unassigned.push(m);
    } else {
      const key = m.assigneeAgent.id;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
  }

  const groups: SwimlaneGroup[] = [];
  for (const [, items] of map) {
    const first = items[0];
    if (!first?.assigneeAgent) continue;
    groups.push({ key: first.assigneeAgent.id, label: first.assigneeAgent.name, missions: items });
  }
  groups.sort((a, b) => a.label.localeCompare(b.label));
  if (unassigned.length) {
    groups.push({ key: "unassigned", label: "Non assigne", missions: unassigned });
  }
  return groups;
}

const priorityOrder: MissionPriority[] = ["critical", "high", "medium", "low"];

function groupByPriority(missions: MissionListItem[]): SwimlaneGroup[] {
  const map = new Map<string, MissionListItem[]>();
  for (const p of priorityOrder) map.set(p, []);

  for (const m of missions) {
    map.get(m.priority)!.push(m);
  }

  return priorityOrder
    .filter((p) => map.get(p)!.length > 0)
    .map((p) => ({
      key: p,
      label: MISSION_PRIORITY_LABELS[p],
      missions: map.get(p)!,
    }));
}

interface BoardSwimlaneViewProps {
  missions: MissionListItem[];
  swimlane: BoardSwimlane;
  visibleStatuses: MissionStatus[];
}

export function BoardSwimlaneView({ missions, swimlane, visibleStatuses }: BoardSwimlaneViewProps) {
  if (swimlane === "none") {
    return (
      <div className="flex gap-4 overflow-x-auto pb-4 px-4">
        {visibleStatuses.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            missions={missions.filter((m) => m.status === status)}
          />
        ))}
      </div>
    );
  }

  const groups =
    swimlane === "assignee" ? groupByAssignee(missions) : groupByPriority(missions);

  return (
    <div className="flex flex-col gap-6 px-4">
      {groups.map((group) => (
        <motion.div
          key={group.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="border border-[var(--color-border)] rounded-lg overflow-hidden"
        >
          <div className="flex items-center gap-3 px-4 py-2.5 bg-[var(--color-bg-tertiary)] border-b border-[var(--color-border)]">
            {swimlane === "assignee" && group.key !== "unassigned" && (
              <Avatar className="w-6 h-6 text-[10px]">
                <AvatarFallback>{getInitials(group.label)}</AvatarFallback>
              </Avatar>
            )}
            {swimlane === "priority" && (
              <Badge priority={group.key as MissionPriority} className="text-[10px]">
                {group.label}
              </Badge>
            )}
            {(swimlane !== "priority") && (
              <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                {group.label}
              </span>
            )}
            <span className="text-xs text-[var(--color-text-tertiary)]">
              {group.missions.length} mission{group.missions.length > 1 ? "s" : ""}
            </span>
          </div>

          <div className="flex gap-4 overflow-x-auto p-3">
            {visibleStatuses.map((status) => (
              <BoardColumn
                key={`${group.key}-${status}`}
                status={status}
                missions={group.missions.filter((m) => m.status === status)}
              />
            ))}
          </div>
        </motion.div>
      ))}
    </div>
  );
}
