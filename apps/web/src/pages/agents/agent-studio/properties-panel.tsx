import { useCallback } from "react";
import type { Node } from "@xyflow/react";
import { cn } from "@orchestrix/ui";
import { NODE_COLORS, type WorkflowNodeData } from "./types.js";

interface PropertiesPanelProps {
  selectedNode: Node<WorkflowNodeData> | null;
  onUpdateNode: (nodeId: string, data: Partial<WorkflowNodeData>) => void;
  onDeleteNode: (nodeId: string) => void;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">{label}</label>
      {children}
    </div>
  );
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(
        "w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--color-border)]",
        "bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]",
        "focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-1 focus:ring-[var(--color-border-focus)]",
        "transition-colors",
      )}
    />
  );
}

function NumberInput({ value, onChange, min, max, step }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      min={min}
      max={max}
      step={step}
      className={cn(
        "w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--color-border)]",
        "bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]",
        "focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-1 focus:ring-[var(--color-border-focus)]",
        "transition-colors",
      )}
    />
  );
}

function SelectInput({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--color-border)]",
        "bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]",
        "focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-1 focus:ring-[var(--color-border-focus)]",
        "transition-colors",
      )}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );
}

function TextareaInput({ value, onChange, placeholder, rows }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows ?? 3}
      className={cn(
        "w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--color-border)]",
        "bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]",
        "focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-1 focus:ring-[var(--color-border-focus)]",
        "transition-colors font-mono resize-none",
      )}
    />
  );
}

export function PropertiesPanel({ selectedNode, onUpdateNode, onDeleteNode }: PropertiesPanelProps) {
  const node = selectedNode;

  const updateData = useCallback(
    (patch: Partial<WorkflowNodeData>) => {
      if (!node) return;
      onUpdateNode(node.id, patch);
    },
    [node, onUpdateNode],
  );

  const updateConfig = useCallback(
    (configPatch: Record<string, unknown>) => {
      if (!node) return;
      onUpdateNode(node.id, {
        config: { ...node.data.config, ...configPatch },
      });
    },
    [node, onUpdateNode],
  );

  if (!node) {
    return (
      <div className="w-64 border-l border-[var(--color-border)] bg-[var(--color-bg-primary)] flex items-center justify-center p-4">
        <div className="text-center">
          <svg className="w-10 h-10 mx-auto text-[var(--color-text-tertiary)] opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zM12 2.25V4.5m5.834.166l-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243l-1.59-1.59" />
          </svg>
          <p className="text-xs text-[var(--color-text-tertiary)] mt-2">Selectionnez un noeud</p>
          <p className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">pour voir ses proprietes</p>
        </div>
      </div>
    );
  }

  const data = node.data;
  const colors = NODE_COLORS[data.nodeType];
  const isTerminal = data.nodeType === "start" || data.nodeType === "end";

  return (
    <div className="w-64 border-l border-[var(--color-border)] bg-[var(--color-bg-primary)] flex flex-col overflow-hidden">
      <div className="px-3 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center"
            style={{ backgroundColor: colors.bg, color: colors.icon }}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z" />
            </svg>
          </div>
          <h3 className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider">Proprietes</h3>
        </div>
        {!isTerminal && (
          <button
            onClick={() => onDeleteNode(node.id)}
            className="p-1 rounded hover:bg-red-50 text-[var(--color-text-tertiary)] hover:text-red-500 transition-colors"
            title="Supprimer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
            </svg>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <Field label="Nom">
          <TextInput
            value={data.label}
            onChange={(v) => updateData({ label: v })}
            placeholder="Nom du noeud"
          />
        </Field>

        <Field label="Description">
          <TextInput
            value={data.description || ""}
            onChange={(v) => updateData({ description: v })}
            placeholder="Description optionnelle"
          />
        </Field>

        <div className="flex items-center gap-2 py-1">
          <span
            className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: colors.bg, color: colors.text }}
          >
            {data.nodeType.toUpperCase()}
          </span>
          <span className="text-[10px] text-[var(--color-text-tertiary)]">ID: {node.id}</span>
        </div>

        {data.nodeType === "agent" && (
          <>
            <div className="h-px bg-[var(--color-border)]" />
            <Field label="Nom de l'agent">
              <TextInput
                value={data.config.agentName || ""}
                onChange={(v) => updateConfig({ agentName: v })}
                placeholder="Ex: Code Reviewer"
              />
            </Field>
            <Field label="Role">
              <SelectInput
                value={data.config.agentRole || "worker"}
                onChange={(v) => updateConfig({ agentRole: v })}
                options={[
                  { value: "worker", label: "Worker" },
                  { value: "analyzer", label: "Analyzer" },
                  { value: "reviewer", label: "Reviewer" },
                  { value: "fixer", label: "Fixer" },
                  { value: "tester", label: "Tester" },
                  { value: "planner", label: "Planner" },
                ]}
              />
            </Field>
            <Field label="Timeout (sec)">
              <NumberInput
                value={data.config.timeout || 300}
                onChange={(v) => updateConfig({ timeout: v })}
                min={10}
                max={3600}
                step={10}
              />
            </Field>
            <Field label="Retries">
              <NumberInput
                value={data.config.retryCount || 0}
                onChange={(v) => updateConfig({ retryCount: v })}
                min={0}
                max={5}
              />
            </Field>
          </>
        )}

        {data.nodeType === "condition" && (
          <>
            <div className="h-px bg-[var(--color-border)]" />
            <Field label="Expression">
              <TextareaInput
                value={data.config.condition || ""}
                onChange={(v) => updateConfig({ condition: v })}
                placeholder="result.status === 'success'"
                rows={2}
              />
            </Field>
          </>
        )}

        {data.nodeType === "loop" && (
          <>
            <div className="h-px bg-[var(--color-border)]" />
            <Field label="Type de boucle">
              <SelectInput
                value={data.config.loopType || "forEach"}
                onChange={(v) => updateConfig({ loopType: v })}
                options={[
                  { value: "forEach", label: "Pour chaque" },
                  { value: "count", label: "Compteur" },
                  { value: "while", label: "Tant que" },
                ]}
              />
            </Field>
            {data.config.loopType === "forEach" && (
              <Field label="Collection">
                <TextInput
                  value={data.config.loopCollection || ""}
                  onChange={(v) => updateConfig({ loopCollection: v })}
                  placeholder="items"
                />
              </Field>
            )}
            {data.config.loopType === "count" && (
              <Field label="Iterations">
                <NumberInput
                  value={data.config.loopCount || 1}
                  onChange={(v) => updateConfig({ loopCount: v })}
                  min={1}
                  max={100}
                />
              </Field>
            )}
            {data.config.loopType === "while" && (
              <Field label="Condition">
                <TextareaInput
                  value={data.config.loopCondition || ""}
                  onChange={(v) => updateConfig({ loopCondition: v })}
                  placeholder="!result.done"
                  rows={2}
                />
              </Field>
            )}
          </>
        )}

        {data.nodeType === "transform" && (
          <>
            <div className="h-px bg-[var(--color-border)]" />
            <Field label="Code de transformation">
              <TextareaInput
                value={data.config.transformCode || ""}
                onChange={(v) => updateConfig({ transformCode: v })}
                placeholder="data.map(item => ({ ...item, processed: true }))"
                rows={4}
              />
            </Field>
          </>
        )}
      </div>
    </div>
  );
}
