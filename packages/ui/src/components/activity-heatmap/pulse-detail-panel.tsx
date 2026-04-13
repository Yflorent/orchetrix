import { motion, AnimatePresence } from "framer-motion";
import type { PulseDetail } from "./heatmap-types.js";
import { formatDate } from "./heatmap-utils.js";
import { cn } from "../../lib/cn.js";

interface PulseDetailPanelProps {
  agentName: string;
  date: string;
  pulses: PulseDetail[];
  loading?: boolean;
  onClose: () => void;
  className?: string;
}

export function PulseDetailPanel({
  agentName,
  date,
  pulses,
  loading,
  onClose,
  className,
}: PulseDetailPanelProps) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.15 }}
        className={cn(
          "rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-md",
          className
        )}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {agentName}
            </h4>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {formatDate(date)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text-secondary)]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-6">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-border-focus)]" />
          </div>
        ) : pulses.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--color-text-tertiary)]">
            Aucune activite
          </p>
        ) : (
          <div className="max-h-64 space-y-1.5 overflow-y-auto">
            {pulses.map((pulse) => (
              <div
                key={pulse.id}
                className="flex items-center justify-between rounded-md bg-[var(--color-bg-secondary)] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {pulse.status && (
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        pulse.status === "success"
                          ? "bg-emerald-500"
                          : pulse.status === "error"
                            ? "bg-red-500"
                            : "bg-amber-500"
                      )}
                    />
                  )}
                  <span className="font-medium text-[var(--color-text-primary)]">
                    {pulse.action}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[var(--color-text-tertiary)]">
                  {pulse.duration != null && (
                    <span>{(pulse.duration / 1000).toFixed(1)}s</span>
                  )}
                  {pulse.cost != null && <span>${pulse.cost.toFixed(3)}</span>}
                  <span>
                    {new Date(pulse.timestamp).toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
