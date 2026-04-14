import { useCallback, useMemo, useState, useEffect, useRef } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
  type NodeTypes,
  type EdgeTypes,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { cn } from "../../lib/cn.js";
import { MissionNode } from "./mission-node.js";
import { DependencyEdge } from "./dependency-edge.js";
import {
  layoutMissions,
  getConnectedPath,
  getPathEdges,
  computeCriticalEdges,
} from "./utils.js";
import {
  STATUS_COLORS,
  type MissionDependencyGraphProps,
  type MissionNodeData,
} from "./types.js";

const nodeTypes: NodeTypes = { missionNode: MissionNode };
const edgeTypes: EdgeTypes = { dependencyEdge: DependencyEdge };

function ArrowMarkers() {
  return (
    <svg className="absolute w-0 h-0">
      <defs>
        <marker id="arrow-default" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#d1d5db" />
        </marker>
        <marker id="arrow-highlighted" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#6366f1" />
        </marker>
        <marker id="arrow-critical" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" />
        </marker>
      </defs>
    </svg>
  );
}

function GraphInner({
  missions,
  onMissionClick,
  selectedMissionId: controlledSelectedId,
  onSelectionChange,
  className,
}: MissionDependencyGraphProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const selectedMissionId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId;
  const containerRef = useRef<HTMLDivElement>(null);

  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => layoutMissions(missions),
    [missions],
  );

  const criticalEdges = useMemo(() => computeCriticalEdges(missions), [missions]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const connectedPath = useMemo(
    () => (selectedMissionId ? getConnectedPath(selectedMissionId, missions) : new Set<string>()),
    [selectedMissionId, missions],
  );

  const pathEdges = useMemo(
    () => getPathEdges(connectedPath, missions),
    [connectedPath, missions],
  );

  const hasSelection = selectedMissionId != null;

  useEffect(() => {
    const { nodes: n, edges: e } = layoutMissions(missions);
    setNodes(n);
    setEdges(e);
  }, [missions, setNodes, setEdges]);

  useEffect(() => {
    setNodes((prev) =>
      prev.map((node) => {
        const isInPath = connectedPath.has(node.id);
        return {
          ...node,
          data: {
            ...node.data,
            highlighted: isInPath && node.id !== selectedMissionId,
            selected: node.id === selectedMissionId,
            dimmed: hasSelection && !isInPath,
            onPath: isInPath,
          },
        };
      }),
    );
  }, [selectedMissionId, connectedPath, hasSelection, setNodes]);

  useEffect(() => {
    setEdges((prev) =>
      prev.map((edge) => {
        const isOnPath = pathEdges.has(edge.id);
        const isCritical = criticalEdges.has(edge.id);
        return {
          ...edge,
          data: {
            ...edge.data,
            highlighted: isOnPath,
            dimmed: hasSelection && !isOnPath,
            critical: isCritical && (!hasSelection || isOnPath),
          },
          animated: !hasSelection || isOnPath,
        };
      }),
    );
  }, [pathEdges, hasSelection, criticalEdges, setEdges]);

  const handleSelect = useCallback(
    (missionId: string | null) => {
      if (controlledSelectedId === undefined) {
        setInternalSelectedId(missionId);
      }
      onSelectionChange?.(missionId);
    },
    [controlledSelectedId, onSelectionChange],
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const mission = (node.data as MissionNodeData).mission;
      const newId = selectedMissionId === node.id ? null : node.id;
      handleSelect(newId);
      onMissionClick?.(mission);
    },
    [onMissionClick, selectedMissionId, handleSelect],
  );

  const onPaneClick = useCallback(() => {
    handleSelect(null);
  }, [handleSelect]);

  const minimapNodeColor = useCallback((node: Node) => {
    const mission = (node.data as MissionNodeData).mission;
    return STATUS_COLORS[mission.status].border;
  }, []);

  const handleExport = useCallback(
    (format: "png" | "svg") => {
      const flowEl = containerRef.current?.querySelector(".react-flow__viewport") as HTMLElement | null;
      if (!flowEl) return;

      if (format === "svg") {
        const clone = flowEl.cloneNode(true) as HTMLElement;
        const wrapper = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        const rect = flowEl.getBoundingClientRect();
        wrapper.setAttribute("width", String(rect.width));
        wrapper.setAttribute("height", String(rect.height));
        wrapper.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        const fo = document.createElementNS("http://www.w3.org/2000/svg", "foreignObject");
        fo.setAttribute("width", "100%");
        fo.setAttribute("height", "100%");
        fo.appendChild(clone);
        wrapper.appendChild(fo);
        const svgData = new XMLSerializer().serializeToString(wrapper);
        const blob = new Blob([svgData], { type: "image/svg+xml" });
        downloadBlob(blob, "dependency-graph.svg");
      } else {
        const canvas = document.createElement("canvas");
        const rect = flowEl.getBoundingClientRect();
        canvas.width = rect.width * 2;
        canvas.height = rect.height * 2;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.scale(2, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, rect.width, rect.height);

        const svgEl = containerRef.current?.querySelector("svg.react-flow__edges");
        if (svgEl) {
          const svgData = new XMLSerializer().serializeToString(svgEl);
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, 0);
            canvas.toBlob((blob) => {
              if (blob) downloadBlob(blob, "dependency-graph.png");
            });
          };
          img.src = "data:image/svg+xml;base64," + btoa(svgData);
        } else {
          canvas.toBlob((blob) => {
            if (blob) downloadBlob(blob, "dependency-graph.png");
          });
        }
      }
    },
    [],
  );

  return (
    <div ref={containerRef} className={cn("w-full h-full min-h-[400px] touch-none relative", className)}>
      <ArrowMarkers />
      <div className="absolute top-3 right-3 z-10 flex gap-1.5">
        <button
          onClick={() => handleExport("png")}
          className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-gray-200 rounded-lg shadow-sm hover:bg-gray-50 transition-colors text-gray-700"
        >
          PNG
        </button>
        <button
          onClick={() => handleExport("svg")}
          className="px-2.5 py-1.5 text-[11px] font-medium bg-white border border-gray-200 rounded-lg shadow-sm hover:bg-gray-50 transition-colors text-gray-700"
        >
          SVG
        </button>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        panOnScroll
        zoomOnPinch
        preventScrolling
        nodesDraggable
      >
        <Controls
          showInteractive={false}
          className="!bg-white !border !border-gray-200 !shadow-md !rounded-lg"
        />
        <MiniMap
          nodeColor={minimapNodeColor}
          maskColor="rgba(0,0,0,0.08)"
          className="!bg-white !border !border-gray-200 !shadow-md !rounded-lg hidden md:block"
          pannable
          zoomable
        />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#e5e7eb" />
      </ReactFlow>
    </div>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
}

export function MissionDependencyGraph(props: MissionDependencyGraphProps) {
  return (
    <ReactFlowProvider>
      <GraphInner {...props} />
    </ReactFlowProvider>
  );
}
