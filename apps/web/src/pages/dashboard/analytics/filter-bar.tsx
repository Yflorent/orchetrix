import { motion } from "framer-motion";
import type { AnalyticsFilters, PeriodPreset, ProjectOption, TeamOption } from "./types.js";

const PERIOD_LABELS: Record<PeriodPreset, string> = {
  "7d": "7 jours",
  "14d": "14 jours",
  "30d": "30 jours",
  "90d": "90 jours",
};

interface FilterBarProps {
  filters: AnalyticsFilters;
  onChange: (next: AnalyticsFilters) => void;
  projects?: ProjectOption[];
  teams?: TeamOption[];
}

export function FilterBar({
  filters,
  onChange,
  projects = [],
  teams = [],
}: FilterBarProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-lg bg-[var(--color-bg-elevated)] border border-[var(--color-border)]"
      role="region"
      aria-label="Filtres analytics"
    >
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">
          Période
        </label>
        <div className="flex gap-1 bg-[var(--color-bg-tertiary)] rounded-md p-0.5">
          {(Object.keys(PERIOD_LABELS) as PeriodPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange({ ...filters, period: p })}
              aria-pressed={filters.period === p}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                filters.period === p
                  ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] shadow-sm"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label
          htmlFor="filter-project"
          className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider"
        >
          Projet
        </label>
        <select
          id="filter-project"
          value={filters.projectId ?? ""}
          onChange={(e) =>
            onChange({ ...filters, projectId: e.target.value === "" ? null : e.target.value })
          }
          className="text-xs px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus:outline-none focus:border-[var(--color-border-focus)]"
        >
          <option value="">Tous les projets</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2">
        <label
          htmlFor="filter-team"
          className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider"
        >
          Équipe
        </label>
        <select
          id="filter-team"
          value={filters.teamId ?? ""}
          onChange={(e) =>
            onChange({ ...filters, teamId: e.target.value === "" ? null : e.target.value })
          }
          className="text-xs px-2 py-1 rounded-md bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus:outline-none focus:border-[var(--color-border-focus)]"
        >
          <option value="">Toutes les équipes</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
    </motion.div>
  );
}
