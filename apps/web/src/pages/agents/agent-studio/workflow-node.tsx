import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { cn } from "@orchestrix/ui";
import { NODE_COLORS, type WorkflowNodeData, type WorkflowNodeType } from "./types.js";

type WorkflowNodeInstance = Node<WorkflowNodeData, "workflowNode">;

function NodeIcon({ type, className }: { type: WorkflowNodeType; className?: string }) {
  const c = cn("w-5 h-5 shrink-0", className);
  switch (type) {
    case "start":
      return (
        <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 010 1.972l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" />
        </svg>
      );
    case "end":
      return (
        <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z" />
        </svg>
      );
    case "agent":
      return (
        <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
        </svg>
      );
    case "condition":
      return (
        <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
        </svg>
      );
    case "loop":
      return (
        <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182M21.015 4.356v4.992" />
        </svg>
      );
    case "transform":
      return (
        <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
        </svg>
      );
  }
}

function StatusIndicator({ running, completed, error }: { running: boolean; completed: boolean; error: boolean }) {
  if (error) {
    return (
      <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white flex items-center justify-center">
        <span className="text-[7px] text-white font-bold">!</span>
      </div>
    );
  }
  if (running) {
    return (
      <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-yellow-400 border-2 border-white">
        <div className="w-full h-full rounded-full animate-ping bg-yellow-400 opacity-75" />
      </div>
    );
  }
  if (completed) {
    return (
      <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-green-500 border-2 border-white flex items-center justify-center">
        <svg className="w-2 h-2 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </div>
    );
  }
  return null;
}

function WorkflowNodeComponent({ data }: NodeProps<WorkflowNodeInstance>) {
  const { nodeType, label, description, config, selected, running, completed, error } = data;
  const colors = NODE_COLORS[nodeType];
  const isTerminal = nodeType === "start" || nodeType === "end";

  return (
    <div
      className={cn(
        "relative rounded-xl border-2 bg-white shadow-md cursor-pointer select-none",
        "hover:shadow-lg transition-all duration-200",
      )}
      style={{
        borderColor: colors.border,
        minWidth: isTerminal ? 120 : 200,
        maxWidth: 260,
        ...(selected
          ? { boxShadow: `0 0 0 3px ${colors.border}40, 0 4px 12px ${colors.border}30` }
          : {}),
      }}
    >
      <StatusIndicator running={running} completed={completed} error={error} />

      {nodeType !== "start" && (
        <Handle
          type="target"
          position={Position.Top}
          className="!w-3 !h-3 !border-2 !border-white !rounded-full"
          style={{ backgroundColor: colors.border }}
        />
      )}

      <div
        className="px-3 py-2 rounded-t-[10px] flex items-center gap-2"
        style={{ backgroundColor: colors.bg }}
      >
        <NodeIcon type={nodeType} className="shrink-0" />
        <span
          className="text-xs font-bold uppercase tracking-wider truncate"
          style={{ color: colors.text }}
        >
          {label}
        </span>
      </div>

      {!isTerminal && (
        <div className="px-3 py-2 space-y-1">
          {description && (
            <p className="text-[10px] text-gray-500 line-clamp-2">{description}</p>
          )}
          {nodeType === "agent" && config.agentName && (
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center">
                <span className="text-[8px] font-semibold text-blue-600">
                  {config.agentName.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()}
                </span>
              </div>
              <span className="text-[10px] text-gray-600 truncate">{config.agentName}</span>
            </div>
          )}
          {nodeType === "condition" && config.condition && (
            <code className="text-[9px] text-yellow-700 bg-yellow-50 px-1.5 py-0.5 rounded block truncate">
              {config.condition}
            </code>
          )}
          {nodeType === "loop" && (
            <span className="text-[10px] text-purple-600 font-medium">
              {config.loopType === "forEach" ? `forEach: ${config.loopCollection || "items"}` :
               config.loopType === "count" ? `${config.loopCount || 0}x` :
               `while: ${config.loopCondition || "..."}`}
            </span>
          )}
          {nodeType === "transform" && config.transformCode && (
            <code className="text-[9px] text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded block truncate">
              {config.transformCode}
            </code>
          )}
        </div>
      )}

      {nodeType !== "end" && (
        <Handle
          type="source"
          position={Position.Bottom}
          className="!w-3 !h-3 !border-2 !border-white !rounded-full"
          style={{ backgroundColor: colors.border }}
        />
      )}

      {nodeType === "condition" && (
        <>
          <Handle
            type="source"
            position={Position.Left}
            id="false"
            className="!w-2.5 !h-2.5 !border-2 !border-white !rounded-full"
            style={{ backgroundColor: "#ef4444" }}
          />
          <Handle
            type="source"
            position={Position.Right}
            id="true"
            className="!w-2.5 !h-2.5 !border-2 !border-white !rounded-full"
            style={{ backgroundColor: "#10b981" }}
          />
        </>
      )}
    </div>
  );
}

export const WorkflowNode = memo(WorkflowNodeComponent);
