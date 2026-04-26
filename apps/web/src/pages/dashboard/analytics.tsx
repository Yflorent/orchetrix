import { useState } from "react";
import { motion } from "framer-motion";
import { Button, TooltipProvider } from "@orchestrix/ui";
import { pageTransition } from "@orchestrix/ui";
import { FilterBar } from "./analytics/filter-bar.js";
import { WidgetGrid } from "./analytics/widget-grid.js";
import { WidgetPicker } from "./analytics/widget-picker.js";
import { WidgetErrorBoundary } from "./analytics/error-boundary.js";
import { useLayout } from "./analytics/use-layout.js";
import type { AnalyticsFilters } from "./analytics/types.js";

const DEFAULT_FILTERS: AnalyticsFilters = {
  period: "30d",
  projectId: null,
  teamId: null,
};

export function AnalyticsDashboardPage() {
  const [filters, setFilters] = useState<AnalyticsFilters>(DEFAULT_FILTERS);
  const { layout, setOrder, addWidget, removeWidget, resizeWidget, reset, syncing } = useLayout();

  return (
    <TooltipProvider>
      <motion.div className="min-h-screen bg-[var(--color-bg-primary)]" {...pageTransition}>
        <header className="sticky top-0 z-20 bg-[var(--color-bg-primary)] border-b border-[var(--color-border)] px-6 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
                Analytics
              </h1>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                Dashboard KPI configurable ·{" "}
                {syncing ? (
                  <span className="text-amber-500">synchronisation…</span>
                ) : (
                  <span>mise en page sauvegardée</span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={reset}>
                Réinitialiser
              </Button>
              <WidgetPicker onAdd={addWidget} />
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-6 py-6 space-y-4">
          <FilterBar filters={filters} onChange={setFilters} />
          <WidgetErrorBoundary>
            <WidgetGrid
              widgets={layout.widgets}
              filters={filters}
              onReorder={setOrder}
              onRemove={removeWidget}
              onResize={resizeWidget}
            />
          </WidgetErrorBoundary>
        </main>
      </motion.div>
    </TooltipProvider>
  );
}
