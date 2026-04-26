import type { ReactNode } from "react";
import { motion } from "framer-motion";

interface WidgetShellProps {
  title: string;
  subtitle?: string;
  loading?: boolean;
  usingMock?: boolean;
  empty?: boolean;
  children: ReactNode;
}

export function WidgetShell({
  title,
  subtitle,
  loading,
  usingMock,
  empty,
  children,
}: WidgetShellProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-start justify-between mb-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">{title}</h3>
          {subtitle && (
            <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">{subtitle}</p>
          )}
        </div>
        {usingMock && (
          <span
            className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-warning-bg)] text-[var(--color-warning)] font-medium"
            title="Données de démonstration — l'API n'a pas répondu"
          >
            DEMO
          </span>
        )}
      </div>
      <div className="flex-1 min-h-0 relative">
        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 flex items-center justify-center z-10 bg-[var(--color-bg-elevated)]/60 backdrop-blur-sm rounded"
            aria-live="polite"
          >
            <span className="text-xs text-[var(--color-text-tertiary)]">Chargement…</span>
          </motion.div>
        )}
        {empty ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-xs text-[var(--color-text-tertiary)]">Aucune donnée</p>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
