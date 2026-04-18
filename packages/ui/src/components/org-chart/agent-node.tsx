import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { cn } from "../../lib/cn.js";
import { statusIndicator, type OrgAgent, type NodeColorSet } from "./types.js";

interface AgentNodeData {
  [key: string]: unknown;
  agent: OrgAgent;
  compact: boolean;
  colors: NodeColorSet;
  highlighted: boolean;
  selected: boolean;
  dimmed: boolean;
}
type AgentNodeType = Node<AgentNodeData, "agentNode">;

const defaultColors: NodeColorSet = { bg: "#f3f4f6", text: "#374151", border: "#9ca3af" };

function AgentNodeComponent({ data }: NodeProps<AgentNodeType>) {
  const { agent, compact, colors = defaultColors, highlighted = false, selected = false, dimmed = false } = data;
  const status = statusIndicator[agent.status] ?? statusIndicator.idle;

  const initials = agent.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const opacity = dimmed ? 0.35 : 1;

  if (compact) {
    return (
      <div
        className={cn(
          "rounded-lg border px-3 py-2 shadow-sm cursor-pointer select-none transition-all duration-200",
          selected && "ring-2 ring-offset-1",
          highlighted && !selected && "ring-1 ring-offset-1",
        )}
        style={{
          borderColor: colors.border,
          backgroundColor: colors.bg,
          minWidth: 140,
          opacity,
          ...(selected ? { boxShadow: `0 0 0 2px ${colors.border}` } : {}),
          ...(highlighted && !selected ? { boxShadow: `0 0 0 1px ${colors.border}` } : {}),
        }}
      >
        <Handle type="target" position={Position.Top} className="!bg-gray-300 !w-2 !h-2 !border-0" />
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: status.color }}
            title={status.label}
          />
          <span
            className="text-xs font-medium truncate"
            style={{ color: colors.text }}
          >
            {agent.name}
          </span>
        </div>
        <Handle type="source" position={Position.Bottom} className="!bg-gray-300 !w-2 !h-2 !border-0" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-xl border-2 bg-white shadow-md cursor-pointer select-none",
        "hover:shadow-lg transition-all duration-200",
      )}
      style={{
        borderColor: colors.border,
        minWidth: 200,
        opacity,
        ...(selected ? { boxShadow: `0 0 0 3px ${colors.border}40, 0 4px 12px ${colors.border}30` } : {}),
        ...(highlighted && !selected ? { boxShadow: `0 0 0 2px ${colors.border}25, 0 2px 8px ${colors.border}15` } : {}),
      }}
    >
      <Handle type="target" position={Position.Top} className="!bg-gray-300 !w-2.5 !h-2.5 !border-0" />

      <div className="flex items-center gap-3 px-3 py-2.5">
        {agent.icon ? (
          <img
            src={agent.icon}
            alt={agent.name}
            className="w-9 h-9 rounded-full object-cover shrink-0"
          />
        ) : (
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0"
            style={{ backgroundColor: colors.bg, color: colors.text, border: `1px solid ${colors.border}` }}
          >
            {initials}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-gray-900 truncate">
              {agent.name}
            </span>
            <span
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: status.color }}
              title={status.label}
            />
          </div>
          {agent.title && (
            <p className="text-xs text-gray-500 truncate">{agent.title}</p>
          )}
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className="inline-block px-1.5 py-px rounded text-[10px] font-medium uppercase tracking-wide"
              style={{ backgroundColor: colors.bg, color: colors.text }}
            >
              {agent.role}
            </span>
            {agent.department && (
              <span className="text-[10px] text-gray-400 truncate">
                {agent.department}
              </span>
            )}
          </div>
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className="!bg-gray-300 !w-2.5 !h-2.5 !border-0" />
    </div>
  );
}

export const AgentNode = memo(AgentNodeComponent);
