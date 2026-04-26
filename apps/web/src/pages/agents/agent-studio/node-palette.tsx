import { useCallback } from "react";
import { cn } from "@orchestrix/ui";
import { PALETTE_ITEMS, type PaletteItem, type WorkflowNodeType, type WorkflowTemplate } from "./types.js";

function PaletteIcon({ type }: { type: WorkflowNodeType }) {
  const c = "w-5 h-5";
  switch (type) {
    case "start":
      return <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 010 1.972l-11.54 6.347a1.125 1.125 0 01-1.667-.986V5.653z" /></svg>;
    case "end":
      return <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z" /></svg>;
    case "agent":
      return <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>;
    case "condition":
      return <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" /></svg>;
    case "loop":
      return <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182M21.015 4.356v4.992" /></svg>;
    case "transform":
      return <svg className={c} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" /></svg>;
  }
}

interface NodePaletteProps {
  onAddNode: (type: WorkflowNodeType) => void;
  onLoadTemplate: (templateId: string) => void;
  templates: WorkflowTemplate[];
  templatesLoading: boolean;
  collapsed: boolean;
  onToggle: () => void;
}

function DraggableItem({ item, onAddNode }: { item: PaletteItem; onAddNode: (type: WorkflowNodeType) => void }) {
  const onDragStart = useCallback(
    (event: React.DragEvent) => {
      event.dataTransfer.setData("application/workflow-node-type", item.type);
      event.dataTransfer.effectAllowed = "move";
    },
    [item.type],
  );

  return (
    <button
      draggable
      onDragStart={onDragStart}
      onClick={() => onAddNode(item.type)}
      className={cn(
        "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left",
        "border border-transparent hover:border-[var(--color-border)]",
        "bg-[var(--color-bg-primary)] hover:bg-[var(--color-bg-secondary)]",
        "transition-all duration-150 cursor-grab active:cursor-grabbing",
        "group",
      )}
    >
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-110"
        style={{ backgroundColor: item.color + "18", color: item.color }}
      >
        <PaletteIcon type={item.type} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">{item.label}</p>
        <p className="text-[10px] text-[var(--color-text-tertiary)] truncate">{item.description}</p>
      </div>
    </button>
  );
}

export function NodePalette({ onAddNode, onLoadTemplate, templates, templatesLoading, collapsed, onToggle }: NodePaletteProps) {
  if (collapsed) {
    return (
      <div className="w-12 border-r border-[var(--color-border)] bg-[var(--color-bg-primary)] flex flex-col items-center py-3 gap-2">
        <button onClick={onToggle} className="p-1.5 rounded-lg hover:bg-[var(--color-bg-secondary)] transition-colors" title="Ouvrir la palette">
          <svg className="w-5 h-5 text-[var(--color-text-secondary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
          </svg>
        </button>
        <div className="w-6 h-px bg-[var(--color-border)]" />
        {PALETTE_ITEMS.map((item) => (
          <button
            key={item.type}
            onClick={() => onAddNode(item.type)}
            className="p-1.5 rounded-lg hover:bg-[var(--color-bg-secondary)] transition-colors"
            title={item.label}
            style={{ color: item.color }}
          >
            <PaletteIcon type={item.type} />
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="w-56 border-r border-[var(--color-border)] bg-[var(--color-bg-primary)] flex flex-col overflow-hidden">
      <div className="px-3 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
        <h3 className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider">Noeuds</h3>
        <button onClick={onToggle} className="p-1 rounded hover:bg-[var(--color-bg-secondary)] transition-colors">
          <svg className="w-4 h-4 text-[var(--color-text-tertiary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M18.75 19.5l-7.5-7.5 7.5-7.5m-6 15L5.25 12l7.5-7.5" />
          </svg>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {PALETTE_ITEMS.map((item) => (
          <DraggableItem key={item.type} item={item} onAddNode={onAddNode} />
        ))}
      </div>
      <div className="border-t border-[var(--color-border)] p-2">
        <h4 className="text-[10px] font-bold text-[var(--color-text-tertiary)] uppercase tracking-wider px-1 mb-1.5">Templates</h4>
        <div className="space-y-1">
          {templatesLoading ? (
            <p className="text-[10px] text-[var(--color-text-tertiary)] px-3 py-2">Chargement...</p>
          ) : templates.length === 0 ? (
            <p className="text-[10px] text-[var(--color-text-tertiary)] px-3 py-2">Aucun template sauvegarde</p>
          ) : (
            templates.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => onLoadTemplate(tpl.id)}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-xs",
                  "bg-[var(--color-bg-primary)] hover:bg-[var(--color-bg-secondary)]",
                  "border border-transparent hover:border-[var(--color-border)]",
                  "transition-all duration-150",
                )}
              >
                <p className="font-semibold text-[var(--color-text-primary)]">{tpl.name}</p>
                <p className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">{tpl.description}</p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
