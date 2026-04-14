import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { cn } from "../../lib/cn.js";
import {
  STATUS_COLORS,
  STATUS_LABELS,
  PRIORITY_INDICATORS,
  type MissionNodeData,
} from "./types.js";

type MissionNodeType = Node<MissionNodeData, "missionNode">;

function MissionNodeComponent({ data }: NodeProps<MissionNodeType>) {
  const { mission, highlighted, selected, dimmed } = data;
  const colors = STATUS_COLORS[mission.status];
  const priority = PRIORITY_INDICATORS[mission.priority];
  const opacity = dimmed ? 0.3 : 1;

  const initials = mission.assigneeAgent
    ? mission.assigneeAgent.name
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : null;

  return (
    <div
      className={cn(
        "rounded-xl border-2 bg-white shadow-md cursor-pointer select-none",
        "hover:shadow-lg transition-all duration-200",
      )}
      style={{
        borderColor: colors.border,
        minWidth: 220,
        maxWidth: 260,
        opacity,
        ...(selected
          ? { boxShadow: `0 0 0 3px ${colors.border}40, 0 4px 12px ${colors.border}30` }
          : {}),
        ...(highlighted && !selected
          ? { boxShadow: `0 0 0 2px ${colors.border}25, 0 2px 8px ${colors.border}15` }
          : {}),
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!bg-gray-300 !w-2.5 !h-2.5 !border-0"
      />

      <div
        className="px-3 py-1.5 rounded-t-[10px] flex items-center justify-between"
        style={{ backgroundColor: colors.bg }}
      >
        <span
          className="text-[10px] font-bold uppercase tracking-wider"
          style={{ color: colors.text }}
        >
          {mission.identifier}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
            style={{ color: priority.color }}
          >
            {priority.icon}
          </span>
          <span
            className="text-[9px] font-medium px-1.5 py-0.5 rounded"
            style={{ backgroundColor: colors.border + "20", color: colors.text }}
          >
            {STATUS_LABELS[mission.status]}
          </span>
        </div>
      </div>

      <div className="px-3 py-2">
        <p className="text-xs font-medium text-gray-900 leading-tight line-clamp-2">
          {mission.title}
        </p>
        {mission.assigneeAgent && (
          <div className="flex items-center gap-1.5 mt-1.5">
            {mission.assigneeAgent.icon ? (
              <img
                src={mission.assigneeAgent.icon}
                alt={mission.assigneeAgent.name}
                className="w-4 h-4 rounded-full object-cover"
              />
            ) : (
              <div
                className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-semibold bg-gray-100 text-gray-600 border border-gray-200"
              >
                {initials}
              </div>
            )}
            <span className="text-[10px] text-gray-500 truncate">
              {mission.assigneeAgent.name}
            </span>
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!bg-gray-300 !w-2.5 !h-2.5 !border-0"
      />
    </div>
  );
}

export const MissionNode = memo(MissionNodeComponent);
