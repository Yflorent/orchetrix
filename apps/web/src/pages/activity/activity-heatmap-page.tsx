import { motion } from "framer-motion";
import {
  ActivityHeatmap,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  pageTransition,
} from "@orchestrix/ui";
import { useActivityHeatmap } from "./use-activity-heatmap.js";

export function ActivityHeatmapPage() {
  const {
    agents,
    cells,
    timeRange,
    setTimeRange,
    selectedCell,
    selectCell,
    pulseDetails,
    pulseDetailsLoading,
    loading,
  } = useActivityHeatmap();

  return (
    <motion.div {...pageTransition} className="mx-auto max-w-7xl p-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          Carte thermique d'activite
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Visualisez l'activite de chaque agent dans le temps
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activite par agent</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-border-focus)]" />
            </div>
          ) : (
            <ActivityHeatmap
              agents={agents}
              cells={cells}
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
              onCellClick={selectCell}
              selectedCell={selectedCell}
              pulseDetails={pulseDetails}
              pulseDetailsLoading={pulseDetailsLoading}
            />
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
