import { memo } from "react";
import {
  BaseEdge,
  getSmoothStepPath,
  type EdgeProps,
  type Edge,
} from "@xyflow/react";
import { DEPENDENCY_TYPE_LABELS, type DependencyEdgeData } from "./types.js";

type DependencyEdgeType = Edge<DependencyEdgeData, "dependencyEdge">;

function DependencyEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
}: EdgeProps<DependencyEdgeType>) {
  const highlighted = data?.highlighted ?? false;
  const dimmed = data?.dimmed ?? false;
  const critical = data?.critical ?? false;
  const dependencyType = data?.dependencyType ?? "finish_to_start";
  const label = DEPENDENCY_TYPE_LABELS[dependencyType];

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 16,
  });

  const strokeColor = critical
    ? "#ef4444"
    : highlighted
      ? "#6366f1"
      : "#d1d5db";

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: highlighted || critical ? 3 : 2,
          opacity: dimmed ? 0.15 : 1,
          transition: "stroke 0.2s, stroke-width 0.2s, opacity 0.2s",
          ...style,
        }}
        markerEnd={`url(#arrow-${highlighted ? "highlighted" : critical ? "critical" : "default"})`}
      />
      {dependencyType !== "finish_to_start" && !dimmed && (
        <foreignObject
          x={labelX - 10}
          y={labelY - 8}
          width={20}
          height={16}
          className="pointer-events-none"
        >
          <div
            className="flex items-center justify-center w-full h-full rounded text-[8px] font-bold"
            style={{
              backgroundColor: highlighted ? "#6366f1" : critical ? "#ef4444" : "#e5e7eb",
              color: highlighted || critical ? "#fff" : "#6b7280",
            }}
          >
            {label}
          </div>
        </foreignObject>
      )}
    </>
  );
}

export const DependencyEdge = memo(DependencyEdgeComponent);
