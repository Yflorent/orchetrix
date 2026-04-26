import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "framer-motion";
import { Badge, Avatar, AvatarFallback } from "@orchestrix/ui";
import type { MissionListItem, MissionPriority } from "@orchestrix/shared";

const priorityIcons: Record<MissionPriority, string> = {
  critical: "!!",
  high: "!",
  medium: "-",
  low: "~",
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function isDueSoon(dueDate: string): boolean {
  const diff = new Date(dueDate).getTime() - Date.now();
  return diff > 0 && diff < 3 * 24 * 60 * 60 * 1000;
}

function isOverdue(dueDate: string): boolean {
  return new Date(dueDate).getTime() < Date.now();
}

interface MissionCardProps {
  mission: MissionListItem;
  isDragging?: boolean;
}

export function MissionCard({ mission, isDragging }: MissionCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
  } = useSortable({ id: mission.id, data: { mission } });

  const dragging = isDragging || isSortableDragging;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`
        group rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3
        cursor-grab active:cursor-grabbing select-none
        hover:border-[var(--color-border-focus)] hover:shadow-sm
        transition-[border-color,box-shadow] duration-150
        ${dragging ? "opacity-50 shadow-lg ring-2 ring-[var(--color-border-focus)]" : ""}
      `}
      layout
      layoutId={mission.id}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-mono text-[var(--color-text-tertiary)]">
          {mission.identifier}
        </span>
        <Badge priority={mission.priority} className="text-[10px] px-1.5 py-0">
          {priorityIcons[mission.priority]}
        </Badge>
      </div>

      <p className="text-sm font-medium text-[var(--color-text-primary)] leading-snug mb-2 line-clamp-2">
        {mission.title}
      </p>

      {(mission.labels?.length ?? 0) > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {(mission.labels ?? []).slice(0, 3).map((label) => (
            <span
              key={label.id}
              className="inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-medium"
              style={{
                backgroundColor: `${label.color}20`,
                color: label.color,
              }}
            >
              {label.name}
            </span>
          ))}
          {(mission.labels?.length ?? 0) > 3 && (
            <span className="text-[10px] text-[var(--color-text-tertiary)]">
              +{(mission.labels?.length ?? 0) - 3}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        {mission.assigneeAgent ? (
          <div className="flex items-center gap-1.5">
            <Avatar className="w-5 h-5 text-[9px]">
              <AvatarFallback>{getInitials(mission.assigneeAgent.name)}</AvatarFallback>
            </Avatar>
            <span className="text-[11px] text-[var(--color-text-secondary)] truncate max-w-[100px]">
              {mission.assigneeAgent.name}
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-[var(--color-text-tertiary)] italic">
            Non assigne
          </span>
        )}

        {mission.dueDate && (
          <span
            className={`text-[11px] font-medium ${
              isOverdue(mission.dueDate)
                ? "text-[var(--color-danger)]"
                : isDueSoon(mission.dueDate)
                  ? "text-[#d97706]"
                  : "text-[var(--color-text-tertiary)]"
            }`}
          >
            {new Date(mission.dueDate).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "short",
            })}
          </span>
        )}
      </div>
    </motion.div>
  );
}

export function MissionCardOverlay({ mission }: { mission: MissionListItem }) {
  return (
    <div className="rounded-lg border-2 border-[var(--color-border-focus)] bg-[var(--color-surface)] p-3 shadow-xl rotate-2 w-[260px]">
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-mono text-[var(--color-text-tertiary)]">
          {mission.identifier}
        </span>
        <Badge priority={mission.priority} className="text-[10px] px-1.5 py-0">
          {priorityIcons[mission.priority]}
        </Badge>
      </div>
      <p className="text-sm font-medium text-[var(--color-text-primary)] leading-snug line-clamp-2">
        {mission.title}
      </p>
    </div>
  );
}
