import { memo } from "react";
import {
  BaseEdge,
  getBezierPath,
  type EdgeProps,
  type Edge,
} from "@xyflow/react";
import type { WorkflowEdgeData } from "./types.js";

type WorkflowEdgeInstance = Edge<WorkflowEdgeData, "workflowEdge">;

function WorkflowEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
  selected,
}: EdgeProps<WorkflowEdgeInstance>) {
  const label = data?.label;
  const isAnimated = data?.animated ?? false;
  const branch = data?.conditionBranch;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const strokeColor = branch === "true"
    ? "#10b981"
    : branch === "false"
      ? "#ef4444"
      : selected
        ? "#6366f1"
        : "#94a3b8";

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 3 : 2,
          transition: "stroke 0.2s, stroke-width 0.2s",
          ...style,
        }}
        markerEnd={`url(#arrow-${branch === "true" ? "success" : branch === "false" ? "error" : selected ? "selected" : "default"})`}
      />
      {isAnimated && (
        <circle r="3" fill={strokeColor}>
          <animateMotion dur="2s" repeatCount="indefinite" path={edgePath} />
        </circle>
      )}
      {label && (
        <foreignObject
          x={labelX - 20}
          y={labelY - 10}
          width={40}
          height={20}
          className="pointer-events-none"
        >
          <div
            className="flex items-center justify-center w-full h-full rounded text-[9px] font-semibold"
            style={{
              backgroundColor: branch === "true" ? "#dcfce7" : branch === "false" ? "#fee2e2" : "#f1f5f9",
              color: branch === "true" ? "#15803d" : branch === "false" ? "#b91c1c" : "#475569",
            }}
          >
            {label}
          </div>
        </foreignObject>
      )}
    </>
  );
}

export const WorkflowEdge = memo(WorkflowEdgeComponent);
