import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { AnimatePresence, motion } from "framer-motion";
import type { MissionListItem, MissionStatus } from "@orchestrix/shared";
import { MISSION_STATUS_LABELS } from "@orchestrix/shared";
import { MissionCard } from "./mission-card.js";

const statusColors: Record<MissionStatus, string> = {
  backlog: "#868e96",
  todo: "#4dabf7",
  in_progress: "#ffd43b",
  in_review: "#da77f2",
  done: "#51cf66",
  blocked: "#ff6b6b",
  cancelled: "#adb5bd",
};

interface BoardColumnProps {
  status: MissionStatus;
  missions: MissionListItem[];
}

export function BoardColumn({ status, missions }: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column-${status}`,
    data: { status },
  });

  const missionIds = missions.map((m) => m.id);
  const color = statusColors[status];

  return (
    <div className="flex flex-col min-w-[280px] max-w-[320px] w-[280px] shrink-0">
      <div className="flex items-center gap-2 px-3 py-2 mb-2">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: color }}
        />
        <h3 className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
          {MISSION_STATUS_LABELS[status]}
        </h3>
        <span className="ml-auto text-xs font-medium text-[var(--color-text-tertiary)] bg-[var(--color-bg-tertiary)] rounded-full px-2 py-0.5">
          {missions.length}
        </span>
      </div>

      <SortableContext items={missionIds} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`
            flex-1 flex flex-col gap-2 p-2 rounded-lg min-h-[120px]
            transition-colors duration-150
            ${isOver ? "bg-[var(--color-border-focus)]" : "bg-[var(--color-bg-secondary)]"}
            ${isOver ? "bg-opacity-10" : ""}
          `}
          style={isOver ? { backgroundColor: `${color}10` } : undefined}
        >
          <AnimatePresence mode="popLayout">
            {missions.map((mission) => (
              <MissionCard key={mission.id} mission={mission} />
            ))}
          </AnimatePresence>

          {missions.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center justify-center py-8 text-xs text-[var(--color-text-tertiary)] italic"
            >
              Aucune mission
            </motion.div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}
