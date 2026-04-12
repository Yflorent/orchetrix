import {
  useCallback,
  useMemo,
  useState,
  useEffect,
  type DragEvent,
} from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  type OnConnect,
  type NodeTypes,
  type EdgeTypes,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { cn } from "../../lib/cn.js";
import { AgentNode } from "./agent-node.js";
import { HierarchyEdge } from "./hierarchy-edge.js";
import { layoutAgents, getAncestorPath, getHighlightedEdges } from "./utils.js";
import {
  buildDepartmentColors,
  getNodeColors,
  type OrgChartProps,
  type OrgAgent,
} from "./types.js";

const nodeTypes: NodeTypes = { agentNode: AgentNode };
const edgeTypes: EdgeTypes = { hierarchyEdge: HierarchyEdge };

export function OrgChart({
  agents,
  onAgentClick,
  onHierarchyChange,
  selectedAgentId: controlledSelectedId,
  onSelectionChange,
  colorMode = "role",
  className,
  compact = false,
}: OrgChartProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const selectedAgentId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId;

  const departmentColors = useMemo(() => buildDepartmentColors(agents), [agents]);

  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => layoutAgents(agents, compact),
    [agents, compact],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [draggedAgentId, setDraggedAgentId] = useState<string | null>(null);

  const ancestorPath = useMemo(
    () => getAncestorPath(selectedAgentId, agents),
    [selectedAgentId, agents],
  );

  const highlightedEdgeIds = useMemo(
    () => getHighlightedEdges(ancestorPath, agents),
    [ancestorPath, agents],
  );

  const hasSelection = selectedAgentId != null;

  useEffect(() => {
    const { nodes: n, edges: e } = layoutAgents(agents, compact);
    setNodes(n);
    setEdges(e);
  }, [agents, compact, setNodes, setEdges]);

  useEffect(() => {
    setNodes((prev) =>
      prev.map((node) => {
        const agent = (node.data as { agent: OrgAgent }).agent;
        const colors = getNodeColors(agent, colorMode, departmentColors);
        const isInPath = ancestorPath.has(node.id);
        return {
          ...node,
          data: {
            ...node.data,
            colors,
            highlighted: isInPath && node.id !== selectedAgentId,
            selected: node.id === selectedAgentId,
            dimmed: hasSelection && !isInPath,
          },
        };
      }),
    );
  }, [selectedAgentId, ancestorPath, hasSelection, colorMode, departmentColors, setNodes]);

  useEffect(() => {
    setEdges((prev) =>
      prev.map((edge) => {
        const isHighlighted = highlightedEdgeIds.has(edge.id);
        const selectedAgent = selectedAgentId ? agents.find((a) => a.id === selectedAgentId) : null;
        const highlightColor = selectedAgent
          ? getNodeColors(selectedAgent, colorMode, departmentColors).border
          : "#6366f1";
        return {
          ...edge,
          data: {
            ...edge.data,
            highlighted: isHighlighted,
            dimmed: hasSelection && !isHighlighted,
            highlightColor,
          },
          animated: !hasSelection || isHighlighted,
        };
      }),
    );
  }, [highlightedEdgeIds, hasSelection, selectedAgentId, agents, colorMode, departmentColors, setEdges]);

  const handleSelect = useCallback(
    (agentId: string | null) => {
      if (controlledSelectedId === undefined) {
        setInternalSelectedId(agentId);
      }
      onSelectionChange?.(agentId);
    },
    [controlledSelectedId, onSelectionChange],
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const agent = (node.data as { agent: OrgAgent }).agent;
      const newId = selectedAgentId === node.id ? null : node.id;
      handleSelect(newId);
      onAgentClick?.(agent);
    },
    [onAgentClick, selectedAgentId, handleSelect],
  );

  const onPaneClick = useCallback(() => {
    handleSelect(null);
  }, [handleSelect]);

  const onNodeDragStart = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (onHierarchyChange) {
        setDraggedAgentId(node.id);
      }
    },
    [onHierarchyChange],
  );

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, draggedNode: Node) => {
      if (!draggedAgentId || !onHierarchyChange) {
        setDraggedAgentId(null);
        return;
      }

      const draggedPos = draggedNode.position;
      let closestId: string | null = null;
      let closestDist = Infinity;

      for (const node of nodes) {
        if (node.id === draggedAgentId) continue;
        const dx = node.position.x - draggedPos.x;
        const dy = node.position.y - draggedPos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < closestDist && dist < 150) {
          closestDist = dist;
          closestId = node.id;
        }
      }

      if (closestId) {
        const currentAgent = agents.find((a) => a.id === draggedAgentId);
        if (currentAgent && currentAgent.reportsTo !== closestId) {
          onHierarchyChange(draggedAgentId, closestId);
        }
      }

      setDraggedAgentId(null);
    },
    [draggedAgentId, nodes, agents, onHierarchyChange],
  );

  const onConnect: OnConnect = useCallback(
    (connection) => {
      if (onHierarchyChange && connection.source && connection.target) {
        onHierarchyChange(connection.target, connection.source);
      }
    },
    [onHierarchyChange],
  );

  const onDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const minimapNodeColor = useCallback(
    (node: Node) => {
      const agent = (node.data as { agent: OrgAgent }).agent;
      const colors = getNodeColors(agent, colorMode, departmentColors);
      return colors.border;
    },
    [colorMode, departmentColors],
  );

  return (
    <div className={cn("w-full h-full min-h-[400px] touch-none", className)}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onNodeDragStart={onNodeDragStart}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        onDragOver={onDragOver}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        panOnScroll
        zoomOnPinch
        preventScrolling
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
