import { useState, useMemo, useEffect, useRef } from "react";
import type { Node, Edge } from "@xyflow/react";
import { cn } from "@orchestrix/ui";
import { NODE_COLORS, type WorkflowNodeData, type WorkflowEdgeData } from "./types.js";
import type { WorkflowRunRow } from "./use-workflow-templates.js";

interface PreviewPanelProps {
  nodes: Node<WorkflowNodeData>[];
  edges: Edge<WorkflowEdgeData>[];
  onSimulationStateChange: (running: boolean, activeNodeId: string | null) => void;
  /** When provided, "Simuler" dispatches a real run via API and polls it.
   * When null, falls back to the client-side animated simulation (for unsaved
   * templates where no server run exists yet). */
  templateId: string | null;
  runTemplate?: (templateId: string) => Promise<WorkflowRunRow>;
  getRun?: (runId: string) => Promise<WorkflowRunRow>;
}

interface SimStep {
  nodeId: string;
  label: string;
  type: string;
  status: "pending" | "running" | "done" | "error";
  duration?: number;
}

function buildExecutionOrder(nodes: Node<WorkflowNodeData>[], edges: Edge<WorkflowEdgeData>[]): SimStep[] {
  const steps: SimStep[] = [];
  const visited = new Set<string>();
  const startNode = nodes.find((n) => n.data.nodeType === "start");
  if (!startNode) return steps;

  function walk(nodeId: string) {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;
    steps.push({
      nodeId: node.id,
      label: node.data.label,
      type: node.data.nodeType,
      status: "pending",
    });
    const outEdges = edges.filter((e) => e.source === nodeId);
    for (const edge of outEdges) {
      walk(edge.target);
    }
  }

  walk(startNode.id);
  return steps;
}

export function PreviewPanel({
  nodes,
  edges,
  onSimulationStateChange,
  templateId,
  runTemplate,
  getRun,
}: PreviewPanelProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [steps, setSteps] = useState<SimStep[]>([]);
  const [_currentStep, setCurrentStep] = useState(-1);
  const [runError, setRunError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollStopRef = useRef(false);
  const [speed, setSpeed] = useState<number>(1000);

  const executionOrder = useMemo(() => buildExecutionOrder(nodes, edges), [nodes, edges]);

  useEffect(() => {
    return () => {
      pollStopRef.current = true;
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const startRemoteSimulation = async () => {
    if (!templateId || !runTemplate || !getRun) return;
    setRunError(null);
    const simSteps: SimStep[] = executionOrder.map((s) => ({ ...s, status: "pending" as const }));
    setSteps(simSteps);
    setCurrentStep(0);
    setIsRunning(true);
    pollStopRef.current = false;

    let run: WorkflowRunRow;
    try {
      run = await runTemplate(templateId);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "Run failed to start");
      setIsRunning(false);
      onSimulationStateChange(false, null);
      return;
    }

    // Poll every 400ms — typical mock agent runs complete in <2s, Claude/HTTP
    // adapters take up to 30s so this loop supports both without tuning.
    while (!pollStopRef.current) {
      try {
        run = await getRun(run.id);
      } catch (err) {
        setRunError(err instanceof Error ? err.message : "Run poll failed");
        break;
      }

      setSteps((prev) =>
        prev.map((s) => {
          const res = run.nodeResults[s.nodeId];
          if (!res) return s;
          return {
            ...s,
            status:
              res.status === "completed"
                ? "done"
                : res.status === "failed"
                  ? "error"
                  : res.status === "running"
                    ? "running"
                    : "pending",
            duration:
              res.startedAt && res.completedAt
                ? new Date(res.completedAt).getTime() - new Date(res.startedAt).getTime()
                : undefined,
          };
        }),
      );

      if (run.currentNodeId) {
        onSimulationStateChange(true, run.currentNodeId);
      }

      if (run.status === "completed" || run.status === "failed" || run.status === "cancelled") {
        if (run.status === "failed") {
          setRunError(run.errorMessage ?? "Workflow failed");
        }
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    setIsRunning(false);
    onSimulationStateChange(false, null);
  };

  const startClientSimulation = () => {
    if (executionOrder.length === 0) return;
    const simSteps: SimStep[] = executionOrder.map((s) => ({ ...s, status: "pending" as const }));
    if (simSteps.length === 0) return;
    simSteps[0] = { ...simSteps[0]!, status: "running" };
    setSteps(simSteps);
    setCurrentStep(0);
    setIsRunning(true);
    onSimulationStateChange(true, simSteps[0]!.nodeId);

    let step = 0;
    intervalRef.current = setInterval(() => {
      step++;
      setSteps((prev) => {
        const next = [...prev];
        const prevItem = next[step - 1];
        if (prevItem) {
          next[step - 1] = { ...prevItem, status: "done", duration: Math.round(Math.random() * 2000 + 500) };
        }
        const currItem = next[step];
        if (currItem) {
          next[step] = { ...currItem, status: "running" };
        }
        return next;
      });
      setCurrentStep(step);

      const currItem = executionOrder[step];
      if (currItem) {
        onSimulationStateChange(true, currItem.nodeId);
      }

      if (step >= executionOrder.length) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setIsRunning(false);
        onSimulationStateChange(false, null);
      }
    }, speed);
  };

  const startSimulation = () => {
    setRunError(null);
    // Saved template + hooks available → real backend run. Otherwise fall back
    // to the animated client preview so an in-progress draft is still testable.
    if (templateId && runTemplate && getRun) {
      void startRemoteSimulation();
    } else {
      startClientSimulation();
    }
  };

  const stopSimulation = () => {
    pollStopRef.current = true;
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);
    setCurrentStep(-1);
    setSteps([]);
    onSimulationStateChange(false, null);
  };

  const nodeCount = nodes.length;
  const edgeCount = edges.length;
  const agentCount = nodes.filter((n) => n.data.nodeType === "agent").length;
  const hasStart = nodes.some((n) => n.data.nodeType === "start");
  const hasEnd = nodes.some((n) => n.data.nodeType === "end");
  const isValid = hasStart && hasEnd && agentCount > 0;

  return (
    <div className="border-t border-[var(--color-border)] bg-[var(--color-bg-primary)]">
      <div className="px-4 py-2 border-b border-[var(--color-border)] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider">Preview</h3>
          <div className="flex items-center gap-2 text-[10px] text-[var(--color-text-tertiary)]">
            <span>{nodeCount} noeuds</span>
            <span className="opacity-40">|</span>
            <span>{edgeCount} aretes</span>
            <span className="opacity-40">|</span>
            <span>{agentCount} agents</span>
          </div>
          {isValid ? (
            <span className="text-[10px] font-semibold text-green-600 bg-green-50 px-1.5 py-0.5 rounded">Valide</span>
          ) : (
            <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">Incomplet</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            disabled={isRunning}
            className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)]"
          >
            <option value={2000}>0.5x</option>
            <option value={1000}>1x</option>
            <option value={500}>2x</option>
            <option value={250}>4x</option>
          </select>
          {!isRunning ? (
            <button
              onClick={startSimulation}
              disabled={!isValid}
              className={cn(
                "px-3 py-1 text-[11px] font-semibold rounded-lg transition-colors",
                isValid
                  ? "bg-[var(--color-border-focus)] text-white hover:opacity-90"
                  : "bg-gray-100 text-gray-400 cursor-not-allowed",
              )}
            >
              Simuler
            </button>
          ) : (
            <button
              onClick={stopSimulation}
              className="px-3 py-1 text-[11px] font-semibold rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors"
            >
              Arreter
            </button>
          )}
        </div>
      </div>

      {steps.length > 0 && (
        <div className="px-4 py-2 flex gap-2 overflow-x-auto">
          {steps.map((step, i) => {
            const colors = NODE_COLORS[step.type as keyof typeof NODE_COLORS] || NODE_COLORS.agent;
            return (
              <div
                key={step.nodeId + i}
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1.5 rounded-lg border shrink-0 transition-all duration-300",
                  step.status === "running" && "ring-2 ring-offset-1",
                )}
                style={{
                  borderColor: step.status === "done" ? "#10b981" : step.status === "running" ? colors.border : "var(--color-border)",
                  backgroundColor: step.status === "done" ? "#ecfdf5" : step.status === "running" ? colors.bg : "var(--color-bg-secondary)",
                  ...(step.status === "running" ? { "--tw-ring-color": colors.border } as React.CSSProperties : {}),
                }}
              >
                {step.status === "done" && (
                  <svg className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                )}
                {step.status === "running" && (
                  <div className="w-3 h-3 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: colors.border, borderTopColor: "transparent" }} />
                )}
                {step.status === "pending" && (
                  <div className="w-3 h-3 rounded-full bg-gray-200" />
                )}
                <span className="text-[10px] font-medium text-[var(--color-text-primary)]">{step.label}</span>
                {step.duration != null && (
                  <span className="text-[9px] text-[var(--color-text-tertiary)]">{step.duration}ms</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {steps.length === 0 && (
        <div className="px-4 py-3 text-center">
          <p className="text-[10px] text-[var(--color-text-tertiary)]">
            {isValid ? "Cliquez sur Simuler pour voir le workflow en action" : "Ajoutez un Debut, une Fin et au moins un Agent pour simuler"}
          </p>
        </div>
      )}

      {runError && (
        <div className="px-4 py-2 border-t border-red-200 bg-red-50">
          <p className="text-[11px] text-red-700">Erreur: {runError}</p>
        </div>
      )}
    </div>
  );
}
