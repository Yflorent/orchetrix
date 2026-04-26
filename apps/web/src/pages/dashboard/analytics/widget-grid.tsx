import { useState, Suspense } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "framer-motion";
import type { AnalyticsFilters, WidgetInstance, WidgetSize } from "./types.js";
import { WIDGET_REGISTRY } from "./widget-registry.js";
import { WidgetErrorBoundary } from "./error-boundary.js";

const SIZE_CLASSES: Record<WidgetSize, string> = {
  small: "md:col-span-3 min-h-[240px]",
  medium: "md:col-span-6 min-h-[280px]",
  large: "md:col-span-12 min-h-[320px]",
};

const SIZE_ORDER: WidgetSize[] = ["small", "medium", "large"];

interface SortableWidgetProps {
  widget: WidgetInstance;
  filters: AnalyticsFilters;
  onRemove: (id: string) => void;
  onResize: (id: string, size: WidgetSize) => void;
}

function SortableWidget({ widget, filters, onRemove, onResize }: SortableWidgetProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: widget.id,
  });
  const def = WIDGET_REGISTRY[widget.type];
  const Component = def?.Component;

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`col-span-12 ${SIZE_CLASSES[widget.size]} group relative flex flex-col p-3 rounded-lg bg-[var(--color-bg-elevated)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)] transition-colors`}
      data-widget-id={widget.id}
      data-widget-type={widget.type}
    >
      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-20">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label="Déplacer"
          title="Déplacer le widget"
          className="p-1 rounded hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] cursor-grab active:cursor-grabbing"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="9" cy="6" r="1.5" />
            <circle cx="15" cy="6" r="1.5" />
            <circle cx="9" cy="12" r="1.5" />
            <circle cx="15" cy="12" r="1.5" />
            <circle cx="9" cy="18" r="1.5" />
            <circle cx="15" cy="18" r="1.5" />
          </svg>
        </button>
        <div className="flex rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]">
          {SIZE_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onResize(widget.id, s)}
              aria-pressed={widget.size === s}
              aria-label={`Taille ${s}`}
              title={s}
              className={`px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                widget.size === s
                  ? "text-[var(--color-text-primary)] bg-[var(--color-bg-elevated)]"
                  : "text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {s === "small" ? "S" : s === "medium" ? "M" : "L"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onRemove(widget.id)}
          aria-label="Supprimer le widget"
          title="Supprimer"
          className="p-1 rounded hover:bg-red-500/10 text-[var(--color-text-tertiary)] hover:text-red-500"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <WidgetErrorBoundary>
        {Component ? (
          <Suspense fallback={
            <div className="flex items-center justify-center h-full">
              <div className="w-5 h-5 border-2 border-[var(--color-border-focus)] border-t-transparent rounded-full animate-spin" />
            </div>
          }>
            <Component filters={filters} />
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full text-xs text-[var(--color-text-tertiary)]">
            Type de widget inconnu : {widget.type}
          </div>
        )}
      </WidgetErrorBoundary>
    </div>
  );
}

interface WidgetGridProps {
  widgets: WidgetInstance[];
  filters: AnalyticsFilters;
  onReorder: (orderedIds: string[]) => void;
  onRemove: (id: string) => void;
  onResize: (id: string, size: WidgetSize) => void;
}

export function WidgetGrid({ widgets, filters, onReorder, onRemove, onResize }: WidgetGridProps) {
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const orderedIds = localOrder ?? widgets.map((w) => w.id);
  const byId = new Map(widgets.map((w) => [w.id, w]));
  const orderedWidgets = orderedIds.map((id) => byId.get(id)).filter((w): w is WidgetInstance => !!w);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      setLocalOrder(null);
      return;
    }
    const from = orderedIds.indexOf(String(active.id));
    const to = orderedIds.indexOf(String(over.id));
    if (from === -1 || to === -1) {
      setLocalOrder(null);
      return;
    }
    const next = arrayMove(orderedIds, from, to);
    setLocalOrder(next);
    onReorder(next);
  };

  if (orderedWidgets.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex flex-col items-center justify-center min-h-[240px] gap-2 rounded-lg bg-[var(--color-bg-elevated)] border border-dashed border-[var(--color-border)] text-center p-6"
      >
        <p className="text-sm text-[var(--color-text-primary)] font-medium">Aucun widget</p>
        <p className="text-xs text-[var(--color-text-tertiary)]">
          Ajoutez un widget via le bouton « + Ajouter ».
        </p>
      </motion.div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={orderedIds} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-12 gap-4">
          {orderedWidgets.map((w) => (
            <SortableWidget
              key={w.id}
              widget={w}
              filters={filters}
              onRemove={onRemove}
              onResize={onResize}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
