import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  Badge,
  Button,
  Input,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, listStagger } from "@orchestrix/ui";
import {
  usePulses,
  PULSE_STATUS_LABELS,
  type PulseFilters,
  type PulseSortField,
  type PulseStatus,
} from "./use-pulses.js";

type StatusBadgeKey = "backlog" | "todo" | "inProgress" | "inReview" | "done" | "blocked" | "cancelled";

const STATUS_BADGE_MAP: Record<string, StatusBadgeKey> = {
  pending: "todo",
  running: "inProgress",
  success: "done",
  failed: "blocked",
  cancelled: "cancelled",
};

type SortableColumn = PulseSortField["field"];

const COLUMNS: { key: SortableColumn; label: string; className: string }[] = [
  { key: "agentName", label: "Agent", className: "min-w-[150px]" },
  { key: "status", label: "Statut", className: "w-[120px]" },
  { key: "startedAt", label: "Démarré", className: "w-[160px]" },
  { key: "durationMs", label: "Durée", className: "w-[100px]" },
  { key: "cost", label: "Coût", className: "w-[90px]" },
];

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatDuration(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const mins = Math.floor(ms / 60_000);
  const secs = Math.round((ms % 60_000) / 1000);
  return `${mins}m ${secs}s`;
}

function formatCost(cost: number): string {
  if (cost === 0) return "—";
  return `$${cost.toFixed(4)}`;
}

function SortIndicator({ sorts, field }: { sorts: PulseSortField[]; field: SortableColumn }) {
  const idx = sorts.findIndex((s) => s.field === field);
  if (idx === -1) return null;
  const s = sorts[idx]!;
  return (
    <span className="inline-flex items-center ml-1 text-[var(--color-border-focus)]">
      {s.direction === "asc" ? "↑" : "↓"}
      {sorts.length > 1 && <span className="text-[10px] ml-0.5 opacity-60">{idx + 1}</span>}
    </span>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-info-bg)] text-[var(--color-border-focus)] px-2 py-0.5 text-xs font-medium">
      {label}
      <button onClick={onRemove} className="ml-0.5 opacity-70 hover:opacity-100 cursor-pointer">
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
    </span>
  );
}

export function PulsesListPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<PulseFilters>({});
  const [sorts, setSorts] = useState<PulseSortField[]>([{ field: "startedAt", direction: "desc" }]);
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [searchValue, setSearchValue] = useState("");
  const tableRef = useRef<HTMLDivElement>(null);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const { pulses, loading, total, hasMore, loadMore } = usePulses({ filters, sorts });

  const handleSearch = useCallback((value: string) => {
    setSearchValue(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setFilters((f) => ({ ...f, search: value || undefined }));
    }, 300);
  }, []);

  const handleSort = useCallback((field: SortableColumn, shiftKey: boolean) => {
    setSorts((prev) => {
      const existing = prev.findIndex((s) => s.field === field);
      if (shiftKey) {
        if (existing !== -1) {
          const copy = [...prev];
          const current = copy[existing]!;
          copy[existing] = { field, direction: current.direction === "asc" ? "desc" : "asc" };
          return copy;
        }
        return [...prev, { field, direction: "asc" }];
      }
      if (existing !== -1 && prev.length === 1) {
        return [{ field, direction: prev[0]!.direction === "asc" ? "desc" : "asc" }];
      }
      return [{ field, direction: "asc" }];
    });
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;

      if (e.key === "j") {
        e.preventDefault();
        setFocusedIdx((prev) => Math.min(prev + 1, pulses.length - 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setFocusedIdx((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter" && focusedIdx >= 0 && focusedIdx < pulses.length) {
        e.preventDefault();
        const pulse = pulses[focusedIdx];
        if (pulse) navigate(`/pulses/${pulse.id}`);
      } else if (e.key === "Escape") {
        setFocusedIdx(-1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pulses, focusedIdx, navigate]);

  useEffect(() => {
    if (focusedIdx < 0) return;
    const row = tableRef.current?.querySelector(`[data-row-index="${focusedIdx}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusedIdx]);

  const activeFilterChips = useMemo(() => {
    const chips: { label: string; remove: () => void }[] = [];
    filters.status?.forEach((s) =>
      chips.push({
        label: PULSE_STATUS_LABELS[s],
        remove: () => setFilters((f) => ({ ...f, status: f.status?.filter((x) => x !== s) })),
      }),
    );
    return chips;
  }, [filters]);

  const hasActiveFilters = activeFilterChips.length > 0 || !!filters.search;

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[1400px] mx-auto px-6 py-6">
        <div className="flex items-end justify-between mb-5 border-b border-[var(--color-border)] pb-4">
          <div>
            <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">Pulses</h1>
            <p className="text-[13px] text-[var(--color-text-secondary)] mt-0.5">
              {total} pulse{total !== 1 ? "s" : ""}
              {hasActiveFilters && " · filtré"}
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={() => navigate("/pulses/new")}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="mr-1">
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            Nouvelle
          </Button>
        </div>

        <div className="mb-4">
          <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[200px] max-w-[400px]">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)]" width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <Input
                  placeholder="Rechercher par agent ou mission..."
                  value={searchValue}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <div className="relative">
                <select
                  className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 text-sm text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] cursor-pointer appearance-none pr-8"
                  value={filters.status?.[0] ?? ""}
                  onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value ? [e.target.value as PulseStatus] : undefined }))}
                >
                  <option value="">Tous les statuts</option>
                  {(Object.entries(PULSE_STATUS_LABELS) as [PulseStatus, string][]).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={() => { setFilters({}); setSearchValue(""); }}>
                  Effacer tout
                </Button>
              )}
            </div>

          {activeFilterChips.length > 0 && (
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              {activeFilterChips.map((c, i) => (
                <FilterChip key={i} label={c.label} onRemove={c.remove} />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--color-border)]">
          <div ref={tableRef} className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  <th className="w-[70px] px-3 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-tertiary)]">
                    Type
                  </th>
                  {COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className={`px-3 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-tertiary)] select-none cursor-pointer hover:text-[var(--color-text-secondary)] ${col.className}`}
                      onClick={(e) => handleSort(col.key, e.shiftKey)}
                    >
                      <span className="inline-flex items-center">
                        {col.label}
                        <SortIndicator sorts={sorts} field={col.key} />
                      </span>
                    </th>
                  ))}
                  <th className="w-[120px] px-3 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-tertiary)]">
                    Mission
                  </th>
                  <th className="w-[100px] px-3 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-tertiary)]">
                    Tokens
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="border-b border-[var(--color-border)]">
                      <td colSpan={COLUMNS.length + 3} className="px-3 py-3">
                        <div className="h-5 bg-[var(--color-bg-tertiary)] rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : pulses.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS.length + 3} className="px-3 py-12 text-center text-[var(--color-text-tertiary)]">
                      <div className="flex flex-col items-center gap-2">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" className="opacity-30">
                          <path d="M3 12h4l3-9 4 18 3-9h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span>Aucune pulse trouvée</span>
                        <Button variant="secondary" size="sm" onClick={() => navigate("/pulses/new")}>
                          Créer une pulse
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pulses.map((p, idx) => (
                    <motion.tr
                      key={p.id}
                      variants={listStagger.item}
                      initial="hidden"
                      animate="visible"
                      data-row-index={idx}
                      className={`border-b border-[var(--color-border)] transition-colors cursor-pointer ${
                        focusedIdx === idx ? "bg-[var(--color-info-bg)]" : "hover:bg-[var(--color-surface-hover)]"
                      }`}
                      onClick={() => navigate(`/pulses/${p.id}`)}
                    >
                      <td className="px-3 py-2.5">
                        <span className="text-xs text-[var(--color-text-tertiary)] font-mono">
                          {p.type}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-[var(--color-info-bg)] text-[var(--color-border-focus)] text-[10px] font-bold flex items-center justify-center">
                            {p.agentName.charAt(0)}
                          </span>
                          <span className="truncate max-w-[120px] font-medium text-[var(--color-text-primary)]">
                            {p.agentName}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge status={STATUS_BADGE_MAP[p.status] ?? "todo"}>
                          {PULSE_STATUS_LABELS[p.status as PulseStatus] ?? p.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                        {formatDate(p.startedAt)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[var(--color-text-secondary)]">
                        {formatDuration(p.durationMs)}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-mono text-[var(--color-text-secondary)]">
                        {formatCost(p.cost)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[var(--color-text-secondary)] truncate max-w-[120px]">
                        {p.missionTitle ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[var(--color-text-tertiary)]">
                        {((p.tokensIn ?? 0) + (p.tokensOut ?? 0)) > 0
                          ? `${((p.tokensIn ?? 0) + (p.tokensOut ?? 0)).toLocaleString("fr-FR")}`
                          : "—"}
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {hasMore && (
          <div className="mt-4 flex justify-center">
            <Button variant="secondary" onClick={loadMore}>
              Charger plus ({pulses.length} / {total})
            </Button>
          </div>
        )}

        <div className="mt-4 flex items-center gap-4 text-xs text-[var(--color-text-tertiary)]">
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">j</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">k</kbd> naviguer</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">Enter</kbd> ouvrir</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">Esc</kbd> désélectionner</span>
        </div>
      </motion.div>
    </TooltipProvider>
  );
}
