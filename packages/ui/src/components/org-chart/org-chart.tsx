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
import { layoutAgents } from "./utils.js";
import { roleColors, type OrgChartProps, type OrgAgent } from "./types.js";

const nodeTypes: NodeTypes = { agentNode: AgentNode };
const edgeTypes: EdgeTypes = { hierarchyEdge: HierarchyEdge };

export function OrgChart({
  agents,
  onAgentClick,
  onHierarchyChange,
  className,
  compact = false,
}: OrgChartProps) {
  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => layoutAgents(agents, compact),
    [agents, compact],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [draggedAgentId, setDraggedAgentId] = useState<string | null>(null);

  useEffect(() => {
    const { nodes: n, edges: e } = layoutAgents(agents, compact);
    setNodes(n);
    setEdges(e);
  }, [agents, compact, setNodes, setEdges]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const agent = (node.data as { agent: OrgAgent }).agent;
      onAgentClick?.(agent);
    },
    [onAgentClick],
  );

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

  const minimapNodeColor = useCallback((node: Node) => {
    const agent = (node.data as { agent: OrgAgent }).agent;
    return roleColors[agent.role]?.border ?? "#9ca3af";
  }, []);

  return (
    <div className={cn("w-full h-full min-h-[400px]", className)}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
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
      >
        <Controls
          showInteractive={false}
          className="!bg-white !border !border-gray-200 !shadow-md !rounded-lg"
        />
        <MiniMap
          nodeColor={minimapNodeColor}
          maskColor="rgba(0,0,0,0.08)"
          className="!bg-white !border !border-gray-200 !shadow-md !rounded-lg"
          pannable
          zoomable
        />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#e5e7eb" />
      </ReactFlow>
    </div>
  );
}
