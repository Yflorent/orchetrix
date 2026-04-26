import { useCallback, useMemo, useState, useRef } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
  addEdge,
  type NodeTypes,
  type EdgeTypes,
  type Node,
  type Edge,
  type Connection,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { motion } from "framer-motion";
import { cn, pageTransition } from "@orchestrix/ui";
import { WorkflowNode } from "./workflow-node.js";
import { WorkflowEdge } from "./workflow-edge.js";
import { NodePalette } from "./node-palette.js";
import { PropertiesPanel } from "./properties-panel.js";
import { PreviewPanel } from "./preview-panel.js";
import {
  type WorkflowNodeType,
  type WorkflowNodeData,
  type WorkflowEdgeData,
  type WorkflowTemplate,
} from "./types.js";
import { useWorkflowTemplates } from "./use-workflow-templates.js";

const nodeTypes: NodeTypes = { workflowNode: WorkflowNode as NodeTypes[string] };
const edgeTypes: EdgeTypes = { workflowEdge: WorkflowEdge as EdgeTypes[string] };

function ArrowMarkers() {
  return (
    <svg className="absolute w-0 h-0">
      <defs>
        <marker id="arrow-default" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" />
        </marker>
        <marker id="arrow-selected" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#6366f1" />
        </marker>
        <marker id="arrow-success" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#10b981" />
        </marker>
        <marker id="arrow-error" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" />
        </marker>
      </defs>
    </svg>
  );
}

let nodeIdCounter = 0;
function generateNodeId(): string {
  return `wf-node-${++nodeIdCounter}-${Date.now()}`;
}

function makeNodeData(type: WorkflowNodeType, overrides?: Partial<WorkflowNodeData>): WorkflowNodeData {
  const labels: Record<WorkflowNodeType, string> = {
    start: "Debut",
    end: "Fin",
    agent: "Agent",
    condition: "Condition",
    loop: "Boucle",
    transform: "Transform",
  };
  return {
    nodeType: type,
    label: labels[type],
    config: {},
    selected: false,
    running: false,
    completed: false,
    error: false,
    ...overrides,
  };
}

function StudioToolbar({
  workflowName,
  onNameChange,
  onSave,
  saving,
  onExportJson,
  onClear,
  nodeCount,
  activeTemplateId,
}: {
  workflowName: string;
  onNameChange: (name: string) => void;
  onSave: () => void;
  saving: boolean;
  onExportJson: () => void;
  onClear: () => void;
  nodeCount: number;
  activeTemplateId: string | null;
}) {
  return (
    <div className="h-12 border-b border-[var(--color-border)] bg-[var(--color-bg-primary)] flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded-lg bg-[var(--color-border-focus)] flex items-center justify-center">
          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
          </svg>
        </div>
        <input
          value={workflowName}
          onChange={(e) => onNameChange(e.target.value)}
          className={cn(
            "text-sm font-semibold bg-transparent border-none outline-none",
            "text-[var(--color-text-primary)]",
            "focus:bg-[var(--color-bg-secondary)] px-2 py-1 rounded-md -ml-2",
            "transition-colors",
          )}
          placeholder="Nom du workflow"
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-[var(--color-text-tertiary)]">{nodeCount} noeuds</span>
        <button
          onClick={onClear}
          className="px-2.5 py-1.5 text-[11px] font-medium border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-secondary)] transition-colors text-[var(--color-text-secondary)]"
        >
          Effacer
        </button>
        <button
          onClick={onSave}
          disabled={saving || nodeCount === 0}
          className="px-2.5 py-1.5 text-[11px] font-medium bg-emerald-600 text-white rounded-lg hover:opacity-90 transition-colors disabled:opacity-50"
        >
          {saving ? "Sauvegarde..." : activeTemplateId ? "Mettre a jour" : "Sauvegarder"}
        </button>
        <button
          onClick={onExportJson}
          className="px-2.5 py-1.5 text-[11px] font-medium bg-[var(--color-border-focus)] text-white rounded-lg hover:opacity-90 transition-colors"
        >
          Exporter JSON
        </button>
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = Node<any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyEdge = Edge<any>;

function StudioInner() {
  const [workflowName, setWorkflowName] = useState("Nouveau Workflow");
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);

  const { templates, isLoading: templatesLoading, create, update, runTemplate, getRun } = useWorkflowTemplates();

  const [nodes, setNodes, onNodesChange] = useNodesState<AnyNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<AnyEdge>([]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    return (nodes.find((n) => n.id === selectedNodeId) ?? null) as Node<WorkflowNodeData> | null;
  }, [selectedNodeId, nodes]);

  const onConnect = useCallback(
    (params: Connection) => {
      const edgeData: WorkflowEdgeData = { animated: false };
      if (params.sourceHandle === "true" || params.sourceHandle === "false") {
        edgeData.label = params.sourceHandle === "true" ? "Oui" : "Non";
        edgeData.conditionBranch = params.sourceHandle;
      }
      const newEdge = {
        ...params,
        id: `e-${params.source}-${params.target}-${Date.now()}`,
        type: "workflowEdge",
        data: edgeData,
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setEdges((eds) => addEdge(newEdge as any, eds as any) as AnyEdge[]);
    },
    [setEdges],
  );

  const onNodeClick = useCallback((_: React.MouseEvent, node: AnyNode) => {
    setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
  }, []);

  const addNode = useCallback(
    (type: WorkflowNodeType, position?: { x: number; y: number }) => {
      const id = generateNodeId();
      const newNode: AnyNode = {
        id,
        type: "workflowNode",
        position: position || {
          x: 250 + Math.random() * 100,
          y: 100 + nodes.length * 120,
        },
        data: makeNodeData(type),
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(id);
    },
    [nodes.length, setNodes],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData("application/workflow-node-type") as WorkflowNodeType;
      if (!type || !reactFlowInstance || !reactFlowWrapper.current) return;

      const bounds = reactFlowWrapper.current.getBoundingClientRect();
      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      });
      addNode(type, position);
    },
    [addNode, reactFlowInstance],
  );

  const loadTemplate = useCallback(
    (templateId: string) => {
      const template = templates.find((t) => t.id === templateId);
      if (!template) return;

      const newNodes = template.nodes.map((n) => ({
        id: n.id,
        type: "workflowNode",
        position: n.position,
        data: makeNodeData(n.type, n.data as Partial<WorkflowNodeData>),
      }));

      const newEdges = template.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "workflowEdge",
        data: {
          animated: false,
          ...e.data,
        } as WorkflowEdgeData,
      }));

      setNodes(newNodes);
      setEdges(newEdges);
      setWorkflowName(template.name);
      setActiveTemplateId(template.id);
      setSelectedNodeId(null);
    },
    [templates, setNodes, setEdges],
  );

  const saveWorkflow = useCallback(() => {
    const graphNodes = nodes.map((n) => {
      const d = n.data as WorkflowNodeData;
      return {
        id: n.id,
        type: d.nodeType,
        position: n.position,
        data: { label: d.label, description: d.description, nodeType: d.nodeType, config: d.config },
      };
    });
    const graphEdges = edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      data: e.data,
    }));

    if (activeTemplateId) {
      update.mutate({
        id: activeTemplateId,
        name: workflowName,
        nodes: graphNodes as WorkflowTemplate["nodes"],
        edges: graphEdges as WorkflowTemplate["edges"],
      });
    } else {
      create.mutate(
        {
          name: workflowName,
          description: "",
          icon: "workflow",
          nodes: graphNodes as WorkflowTemplate["nodes"],
          edges: graphEdges as WorkflowTemplate["edges"],
        },
        {
          onSuccess: (row) => setActiveTemplateId(row.id),
        },
      );
    }
  }, [activeTemplateId, workflowName, nodes, edges, create, update]);

  const updateNode = useCallback(
    (nodeId: string, dataPatch: Partial<WorkflowNodeData>) => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...(n.data as WorkflowNodeData), ...dataPatch } }
            : n,
        ),
      );
    },
    [setNodes],
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      setNodes((prev) => prev.filter((n) => n.id !== nodeId));
      setEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
      if (selectedNodeId === nodeId) setSelectedNodeId(null);
    },
    [selectedNodeId, setNodes, setEdges],
  );

  const clearCanvas = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setActiveTemplateId(null);
    setWorkflowName("Nouveau Workflow");
  }, [setNodes, setEdges]);

  const exportJson = useCallback(() => {
    const workflow = {
      name: workflowName,
      nodes: nodes.map((n) => {
        const d = n.data as WorkflowNodeData;
        return {
          id: n.id,
          type: d.nodeType,
          position: n.position,
          data: { label: d.label, description: d.description, nodeType: d.nodeType, config: d.config },
        };
      }),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        data: e.data,
      })),
    };
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = `${workflowName.replace(/\s+/g, "-").toLowerCase()}.json`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  }, [workflowName, nodes, edges]);

  const onSimulationStateChange = useCallback(
    (running: boolean, activeNodeId: string | null) => {
      setNodes((prev) =>
        prev.map((n) => {
          const d = n.data as WorkflowNodeData;
          return {
            ...n,
            data: {
              ...d,
              running: running && n.id === activeNodeId,
              completed: running ? (d.completed || (d.running && n.id !== activeNodeId)) : false,
            },
          };
        }),
      );
      setEdges((prev) =>
        prev.map((e) => ({
          ...e,
          data: { ...(e.data as WorkflowEdgeData), animated: running },
        })),
      );
    },
    [setNodes, setEdges],
  );

  const displayNodes = useMemo(
    () => nodes.map((n) => ({
      ...n,
      data: { ...(n.data as WorkflowNodeData), selected: n.id === selectedNodeId },
    })),
    [nodes, selectedNodeId],
  );

  return (
    <motion.div {...pageTransition} className="h-[calc(100vh-64px)] flex flex-col">
      <StudioToolbar
        workflowName={workflowName}
        onNameChange={setWorkflowName}
        onSave={saveWorkflow}
        saving={create.isPending || update.isPending}
        onExportJson={exportJson}
        onClear={clearCanvas}
        nodeCount={nodes.length}
        activeTemplateId={activeTemplateId}
      />

      <div className="flex-1 flex overflow-hidden">
        <NodePalette
          onAddNode={addNode}
          onLoadTemplate={loadTemplate}
          templates={templates}
          templatesLoading={templatesLoading}
          collapsed={paletteCollapsed}
          onToggle={() => setPaletteCollapsed((v) => !v)}
        />

        <div className="flex-1 flex flex-col">
          <div
            ref={reactFlowWrapper}
            className="flex-1 relative touch-none"
            onDragOver={onDragOver}
            onDrop={onDrop}
          >
            <ArrowMarkers />
            <ReactFlow
              nodes={displayNodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              onInit={(instance) => setReactFlowInstance(instance as unknown as ReactFlowInstance)}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              fitViewOptions={{ padding: 0.3 }}
              minZoom={0.1}
              maxZoom={3}
              proOptions={{ hideAttribution: true }}
              panOnScroll
              zoomOnPinch
              preventScrolling
              nodesDraggable
              deleteKeyCode="Delete"
              snapToGrid
              snapGrid={[20, 20]}
              defaultEdgeOptions={{ type: "workflowEdge" }}
            >
              <Controls
                showInteractive={false}
                className="!bg-white !border !border-gray-200 !shadow-md !rounded-lg"
              />
              <MiniMap
                nodeColor={() => "#6366f1"}
                maskColor="rgba(0,0,0,0.08)"
                className="!bg-white !border !border-gray-200 !shadow-md !rounded-lg hidden md:block"
                pannable
                zoomable
              />
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#e5e7eb" />
            </ReactFlow>

            <button
              onClick={() => setShowPreview((v) => !v)}
              className={cn(
                "absolute bottom-3 left-3 z-10 px-2.5 py-1.5 text-[11px] font-medium rounded-lg shadow-sm transition-colors",
                "bg-white border border-gray-200 hover:bg-gray-50 text-gray-700",
              )}
            >
              {showPreview ? "Masquer preview" : "Afficher preview"}
            </button>
          </div>

          {showPreview && (
            <PreviewPanel
              nodes={nodes as Node<WorkflowNodeData>[]}
              edges={edges as Edge<WorkflowEdgeData>[]}
              onSimulationStateChange={onSimulationStateChange}
              templateId={activeTemplateId}
              runTemplate={(id) => runTemplate.mutateAsync(id)}
              getRun={getRun}
            />
          )}
        </div>

        <PropertiesPanel
          selectedNode={selectedNode}
          onUpdateNode={updateNode}
          onDeleteNode={deleteNode}
        />
      </div>
    </motion.div>
  );
}

export function AgentStudioPage() {
  return (
    <ReactFlowProvider>
      <StudioInner />
    </ReactFlowProvider>
  );
}
