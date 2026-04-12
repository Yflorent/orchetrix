import { memo } from "react";
import {
  BaseEdge,
  getSmoothStepPath,
  type EdgeProps,
  type Edge,
} from "@xyflow/react";

type HierarchyEdgeData = {
  highlighted?: boolean;
  dimmed?: boolean;
  highlightColor?: string;
};
type HierarchyEdgeType = Edge<HierarchyEdgeData, "hierarchyEdge">;

function HierarchyEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
}: EdgeProps<HierarchyEdgeType>) {
  const highlighted = data?.highlighted ?? false;
  const dimmed = data?.dimmed ?? false;
  const highlightColor = data?.highlightColor ?? "#6366f1";

  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  });

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      style={{
        stroke: highlighted ? highlightColor : "#d1d5db",
        strokeWidth: highlighted ? 3 : 2,
        opacity: dimmed ? 0.2 : 1,
        transition: "stroke 0.2s, stroke-width 0.2s, opacity 0.2s",
        ...style,
      }}
    />
  );
}

export const HierarchyEdge = memo(HierarchyEdgeComponent);
