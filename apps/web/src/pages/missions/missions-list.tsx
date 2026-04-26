import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Badge,
  Button,
  Input,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@orchestrix/ui";
import {
  MISSION_STATUS_LABELS,
  MISSION_PRIORITY_LABELS,
  formatDate,
  type MissionStatus,
  type MissionPriority,
  type MissionListItem,
  type MissionFilters,
  type MissionSortField,
} from "@orchestrix/shared";
import { pageTransition, fadeIn, listStagger } from "@orchestrix/ui";
import { useMissions } from "./use-missions.js";
import { useMissionAgents, useMissionLabels } from "./use-mission-filters.js";
import { CreateMissionDialog } from "./components/create-mission-dialog.js";

type StatusBadgeKey = "backlog" | "todo" | "inProgress" | "inReview" | "done" | "blocked" | "cancelled";
type PriorityBadgeKey = "critical" | "high" | "medium" | "low";

const STATUS_BADGE_MAP: Record<MissionStatus, StatusBadgeKey> = {
  backlog: "backlog",
  todo: "todo",
  in_progress: "inProgress",
  in_review: "inReview",
  done: "done",
  blocked: "blocked",
  cancelled: "cancelled",
};

const PRIORITY_BADGE_MAP: Record<MissionPriority, PriorityBadgeKey> = {
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
};

type SortableColumn = MissionSortField["field"];

const COLUMNS: { key: SortableColumn; label: string; className: string }[] = [
  { key: "identifier", label: "ID", className: "w-[100px]" },
  { key: "title", label: "Titre", className: "min-w-[250px]" },
  { key: "status", label: "Statut", className: "w-[130px]" },
  { key: "priority", label: "Priorité", className: "w-[110px]" },
  { key: "assigneeAgent", label: "Assigné", className: "w-[150px]" },
  { key: "createdAt", label: "Créé le", className: "w-[110px]" },
  { key: "dueDate", label: "Échéance", className: "w-[110px]" },
];

function exportCSV(missions: MissionListItem[]) {
  const headers = ["Identifiant", "Titre", "Statut", "Priorité", "Assigné", "Labels", "Créé le", "Échéance"];
  const rows = missions.map((m: MissionListItem) => [
    m.identifier,
    `"${m.title.replace(/"/g, '""')}"`,
    MISSION_STATUS_LABELS[m.status],
    MISSION_PRIORITY_LABELS[m.priority],
    m.assigneeAgent?.name ?? "",
    m.labels.map((l: { name: string }) => l.name).join("; "),
    formatDate(m.createdAt),
    m.dueDate ? formatDate(m.dueDate) : "",
  ]);
  const csv = [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `missions-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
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

function MultiSelectDropdown<T extends string>({
  label,
  options,
  value,
  onChange,
  renderOption,
}: {
  label: string;
  options: T[];
  value: T[];
  onChange: (v: T[]) => void;
  renderOption: (o: T) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const toggle = (o: T) => {
    onChange(value.includes(o) ? value.filter((v: T) => v !== o) : [...value, o]);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex h-9 items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 text-sm text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] cursor-pointer"
      >
        {label}
        {value.length > 0 && (
          <span className="rounded-full bg-primary-600 text-white text-xs w-5 h-5 flex items-center justify-center">
            {value.length}
          </span>
        )}
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="opacity-50">
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            {...fadeIn}
            className="absolute top-full left-0 z-[var(--z-dropdown)] mt-1 min-w-[180px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg p-1"
          >
            {options.map((o: T) => (
              <button
                key={o}
                onClick={() => toggle(o)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
              >
                <span className={`w-4 h-4 rounded border flex items-center justify-center text-white text-xs ${value.includes(o) ? "bg-primary-600 border-primary-600" : "border-[var(--color-border)]"}`}>
                  {value.includes(o) && (
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                </span>
                {renderOption(o)}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SortIndicator({ sorts, field }: { sorts: MissionSortField[]; field: SortableColumn }) {
  const idx = sorts.findIndex((s: MissionSortField) => s.field === field);
  if (idx === -1) return null;
  const s = sorts[idx]!;
  return (
    <span className="inline-flex items-center ml-1 text-[var(--color-border-focus)]">
      {s.direction === "asc" ? "↑" : "↓"}
      {sorts.length > 1 && <span className="text-[10px] ml-0.5 opacity-60">{idx + 1}</span>}
    </span>
  );
}

export function MissionsListPage() {
  const agents = useMissionAgents();
  const labels = useMissionLabels();
  const [filters, setFilters] = useState<MissionFilters>({});
  const [sorts, setSorts] = useState<MissionSortField[]>([{ field: "createdAt", direction: "desc" }]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const tableRef = useRef<HTMLDivElement>(null);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const { missions, allFiltered, loading, total, hasMore, loadMore } = useMissions({ filters, sorts });

  const handleSearch = useCallback((value: string) => {
    setSearchValue(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setFilters((f: MissionFilters) => ({ ...f, search: value || undefined }));
    }, 300);
  }, []);

  const handleSort = useCallback((field: SortableColumn, shiftKey: boolean) => {
    setSorts((prev: MissionSortField[]) => {
      const existing = prev.findIndex((s: MissionSortField) => s.field === field);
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

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev: Set<string>) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelected((prev: Set<string>) =>
      prev.size === missions.length ? new Set() : new Set(missions.map((m: MissionListItem) => m.id)),
    );
  }, [missions]);

  const batchUpdateStatus = useCallback((_status: MissionStatus) => {
    setSelected(new Set());
  }, []);

  const batchAssign = useCallback((_agentId: string) => {
    setSelected(new Set());
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;

      if (e.key === "j") {
        e.preventDefault();
        setFocusedIdx((prev: number) => Math.min(prev + 1, missions.length - 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setFocusedIdx((prev: number) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter" && focusedIdx >= 0 && focusedIdx < missions.length) {
        e.preventDefault();
        const mission = missions[focusedIdx];
        if (mission) window.location.href = `/missions/${mission.id}`;
      } else if (e.key === "x" && focusedIdx >= 0 && focusedIdx < missions.length) {
        e.preventDefault();
        const mission = missions[focusedIdx];
        if (mission) toggleSelect(mission.id);
      } else if (e.key === "Escape") {
        if (selected.size > 0) {
          setSelected(new Set());
        } else {
          setFocusedIdx(-1);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [missions, focusedIdx, selected, toggleSelect]);

  useEffect(() => {
    if (focusedIdx < 0) return;
    const row = tableRef.current?.querySelector(`[data-row-index="${focusedIdx}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusedIdx]);

  const activeFilterChips = useMemo(() => {
    const chips: { label: string; remove: () => void }[] = [];
    filters.status?.forEach((s: MissionStatus) =>
      chips.push({
        label: MISSION_STATUS_LABELS[s],
        remove: () => setFilters((f: MissionFilters) => ({ ...f, status: f.status?.filter((x: MissionStatus) => x !== s) })),
      }),
    );
    filters.priority?.forEach((p: MissionPriority) =>
      chips.push({
        label: MISSION_PRIORITY_LABELS[p],
        remove: () => setFilters((f: MissionFilters) => ({ ...f, priority: f.priority?.filter((x: MissionPriority) => x !== p) })),
      }),
    );
    if (filters.assigneeAgentId) {
      const name = agents.find((a) => a.id === filters.assigneeAgentId)?.name ?? "Agent";
      chips.push({ label: name, remove: () => setFilters((f: MissionFilters) => ({ ...f, assigneeAgentId: undefined })) });
    }
    filters.labels?.forEach((lid: string) => {
      const name = labels.find((l) => l.id === lid)?.name ?? lid;
      chips.push({
        label: name,
        remove: () => setFilters((f: MissionFilters) => ({ ...f, labels: f.labels?.filter((x: string) => x !== lid) })),
      });
    });
    if (filters.dateFrom) chips.push({ label: `Depuis ${filters.dateFrom}`, remove: () => setFilters((f: MissionFilters) => ({ ...f, dateFrom: undefined })) });
    if (filters.dateTo) chips.push({ label: `Jusqu'au ${filters.dateTo}`, remove: () => setFilters((f: MissionFilters) => ({ ...f, dateTo: undefined })) });
    return chips;
  }, [filters]);

  const hasActiveFilters = activeFilterChips.length > 0 || !!filters.search;

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[1400px] mx-auto px-6 py-6">
        <div className="flex items-end justify-between mb-5 border-b border-[var(--color-border)] pb-4">
          <div>
            <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">Missions</h1>
            <p className="text-[13px] text-[var(--color-text-secondary)] mt-0.5">
              {total} mission{total !== 1 ? "s" : ""}
              {hasActiveFilters && " · filtré"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <CreateMissionDialog />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => exportCSV(allFiltered)}>
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M2 10v3a1 1 0 001 1h10a1 1 0 001-1v-3M8 2v8M5 7l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  CSV
                </Button>
              </TooltipTrigger>
              <TooltipContent>Exporter les missions filtrées en CSV</TooltipContent>
            </Tooltip>
          </div>
        </div>

        <div className="mb-4">
          <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[200px] max-w-[400px]">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)]" width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <Input
                  placeholder="Rechercher par titre ou identifiant..."
                  value={searchValue}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <MultiSelectDropdown
                label="Statut"
                options={Object.keys(MISSION_STATUS_LABELS) as MissionStatus[]}
                value={filters.status ?? []}
                onChange={(v: MissionStatus[]) => setFilters((f: MissionFilters) => ({ ...f, status: v.length ? v : undefined }))}
                renderOption={(o: MissionStatus) => <Badge status={STATUS_BADGE_MAP[o]}>{MISSION_STATUS_LABELS[o]}</Badge>}
              />
              <MultiSelectDropdown
                label="Priorité"
                options={Object.keys(MISSION_PRIORITY_LABELS) as MissionPriority[]}
                value={filters.priority ?? []}
                onChange={(v: MissionPriority[]) => setFilters((f: MissionFilters) => ({ ...f, priority: v.length ? v : undefined }))}
                renderOption={(o: MissionPriority) => <Badge priority={PRIORITY_BADGE_MAP[o]}>{MISSION_PRIORITY_LABELS[o]}</Badge>}
              />

              <div className="relative">
                <select
                  className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 text-sm text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] cursor-pointer appearance-none pr-8"
                  value={filters.assigneeAgentId ?? ""}
                  onChange={(e) => setFilters((f: MissionFilters) => ({ ...f, assigneeAgentId: e.target.value || undefined }))}
                >
                  <option value="">Assigné</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>

              <MultiSelectDropdown
                label="Labels"
                options={labels.map((l) => l.id)}
                value={filters.labels ?? []}
                onChange={(v: string[]) => setFilters((f: MissionFilters) => ({ ...f, labels: v.length ? v : undefined }))}
                renderOption={(id: string) => {
                  const lbl = labels.find((l) => l.id === id);
                  return (
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: lbl?.color }} />
                      {lbl?.name}
                    </span>
                  );
                }}
              />

              <Button variant="ghost" size="sm" onClick={() => setFiltersOpen(!filtersOpen)}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M2 4h12M4 8h8M6 12h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                {filtersOpen ? "Masquer filtres" : "Plus de filtres"}
              </Button>

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={() => { setFilters({}); setSearchValue(""); }}>
                  Effacer tout
                </Button>
              )}
            </div>

            <AnimatePresence>
              {filtersOpen && (
                <motion.div {...fadeIn} className="mt-3 pt-3 border-t border-[var(--color-border)] flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label className="text-sm text-[var(--color-text-secondary)]">Du</label>
                    <Input
                      type="date"
                      value={filters.dateFrom ?? ""}
                      onChange={(e) => setFilters((f: MissionFilters) => ({ ...f, dateFrom: e.target.value || undefined }))}
                      className="w-[160px]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-sm text-[var(--color-text-secondary)]">Au</label>
                    <Input
                      type="date"
                      value={filters.dateTo ?? ""}
                      onChange={(e) => setFilters((f: MissionFilters) => ({ ...f, dateTo: e.target.value || undefined }))}
                      className="w-[160px]"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          {activeFilterChips.length > 0 && (
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              {activeFilterChips.map((c, i) => (
                <FilterChip key={i} label={c.label} onRemove={c.remove} />
              ))}
            </div>
          )}
        </div>

        <AnimatePresence>
          {selected.size > 0 && (
            <motion.div {...fadeIn} className="mb-3">
              <div className="border border-[var(--color-border-focus)]/30 bg-[var(--color-info-bg)] rounded-lg p-3 flex items-center gap-4">
                <span className="text-sm font-medium text-[var(--color-border-focus)]">
                  {selected.size} sélectionnée{selected.size > 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    className="h-8 rounded-md border border-[var(--color-border)] bg-white px-2 text-sm cursor-pointer"
                    defaultValue=""
                    onChange={(e) => { if (e.target.value) batchUpdateStatus(e.target.value as MissionStatus); e.target.value = ""; }}
                  >
                    <option value="" disabled>Changer statut</option>
                    {(Object.entries(MISSION_STATUS_LABELS) as [MissionStatus, string][]).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <select
                    className="h-8 rounded-md border border-[var(--color-border)] bg-white px-2 text-sm cursor-pointer"
                    defaultValue=""
                    onChange={(e) => { if (e.target.value) batchAssign(e.target.value); e.target.value = ""; }}
                  >
                    <option value="" disabled>Assigner à</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  Désélectionner
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="border-t border-[var(--color-border)]">
          <div ref={tableRef} className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={missions.length > 0 && selected.size === missions.length}
                      onChange={toggleSelectAll}
                      className="rounded cursor-pointer"
                    />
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
                  <th className="w-[80px] px-3 py-2.5">
                    <span className="sr-only">Labels</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="border-b border-[var(--color-border)]">
                      <td colSpan={COLUMNS.length + 2} className="px-3 py-3">
                        <div className="h-5 bg-[var(--color-bg-tertiary)] rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : missions.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS.length + 2} className="px-3 py-12 text-center text-[var(--color-text-tertiary)]">
                      Aucune mission trouvée
                    </td>
                  </tr>
                ) : (
                  missions.map((m: MissionListItem, idx: number) => (
                    <motion.tr
                      key={m.id}
                      variants={listStagger.item}
                      initial="hidden"
                      animate="visible"
                      data-row-index={idx}
                      className={`border-b border-[var(--color-border)] transition-colors cursor-pointer ${
                        focusedIdx === idx ? "bg-[var(--color-info-bg)]" : ""
                      } ${selected.has(m.id) ? "bg-[var(--color-info-bg)]" : "hover:bg-[var(--color-surface-hover)]"}`}
                      onClick={() => setFocusedIdx(idx)}
                    >
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected.has(m.id)}
                          onChange={() => toggleSelect(m.id)}
                          className="rounded cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-[var(--color-text-tertiary)]">
                        {m.identifier}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-medium text-[var(--color-text-primary)] line-clamp-1">
                          {m.title}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge status={STATUS_BADGE_MAP[m.status]}>
                          {MISSION_STATUS_LABELS[m.status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge priority={PRIORITY_BADGE_MAP[m.priority]}>
                          {MISSION_PRIORITY_LABELS[m.priority]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                        {m.assigneeAgent ? (
                          <span className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-[var(--color-info-bg)] text-[var(--color-border-focus)] text-[10px] font-bold flex items-center justify-center">
                              {m.assigneeAgent.name.charAt(0)}
                            </span>
                            <span className="truncate max-w-[100px]">{m.assigneeAgent.name}</span>
                          </span>
                        ) : (
                          <span className="text-[var(--color-text-tertiary)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--color-text-secondary)] text-xs">
                        {formatDate(m.createdAt)}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {m.dueDate ? (
                          <span className={new Date(m.dueDate) < new Date() ? "text-[var(--color-danger)] font-medium" : "text-[var(--color-text-secondary)]"}>
                            {formatDate(m.dueDate)}
                          </span>
                        ) : (
                          <span className="text-[var(--color-text-tertiary)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          {m.labels.map((l) => (
                            <span
                              key={l.id}
                              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
                              style={{ backgroundColor: l.color }}
                            >
                              {l.name}
                            </span>
                          ))}
                        </div>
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
              Charger plus ({missions.length} / {total})
            </Button>
          </div>
        )}

        <div className="mt-4 flex items-center gap-4 text-xs text-[var(--color-text-tertiary)]">
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">j</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">k</kbd> naviguer</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">x</kbd> sélectionner</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">Enter</kbd> ouvrir</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">Esc</kbd> désélectionner</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-mono">Shift</kbd>+clic tri secondaire</span>
        </div>
      </motion.div>
    </TooltipProvider>
  );
}
