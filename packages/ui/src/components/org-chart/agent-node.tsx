import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { cn } from "../../lib/cn.js";
import { roleColors, statusIndicator, type OrgAgent } from "./types.js";

interface AgentNodeData {
  [key: string]: unknown;
  agent: OrgAgent;
  compact: boolean;
}
type AgentNodeType = Node<AgentNodeData, "agentNode">;

function AgentNodeComponent({ data }: NodeProps<AgentNodeType>) {
  const { agent, compact } = data;
  const colors = roleColors[agent.role] ?? roleColors.engineer;
  const status = statusIndicator[agent.status] ?? statusIndicator.idle;

  const initials = agent.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (compact) {
    return (
      <div
        className="rounded-lg border px-3 py-2 shadow-sm cursor-pointer select-none"
        style={{
          borderColor: colors.border,
          backgroundColor: colors.bg,
          minWidth: 140,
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
        "hover:shadow-lg transition-shadow duration-200",
      )}
      style={{
        borderColor: colors.border,
        minWidth: 200,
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
          <span
            className="inline-block mt-0.5 px-1.5 py-px rounded text-[10px] font-medium uppercase tracking-wide"
            style={{ backgroundColor: colors.bg, color: colors.text }}
          >
            {agent.role}
          </span>
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className="!bg-gray-300 !w-2.5 !h-2.5 !border-0" />
    </div>
  );
}

export const AgentNode = memo(AgentNodeComponent);
