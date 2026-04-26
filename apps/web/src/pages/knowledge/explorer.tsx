import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router";
import {
  Button,
  Input,
  Card,
  CardContent,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, fadeIn, listStagger } from "@orchestrix/ui";
import { useKnowledge } from "./use-knowledge.js";
import { DocumentCard } from "./components/document-card.js";
import { TagFilter } from "./components/tag-filter.js";
import { DocumentPreview } from "./components/document-preview.js";
import { KnowledgeGraph } from "./components/knowledge-graph.js";
import { UploadZone } from "./components/upload-zone.js";
import {
  STATUS_LABELS,
  SOURCE_TYPE_LABELS,
  type KnowledgeFilters,
  type KnowledgeSortField,
  type KnowledgeDocumentStatus,
  type KnowledgeSourceType,
  type KnowledgeDocumentItem,
} from "./types.js";
import { useKnowledgeTags } from "./use-knowledge.js";

type ViewMode = "grid" | "list" | "graph";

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
    onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o]);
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
            {options.map((o) => (
              <button
                key={o}
                onClick={() => toggle(o)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
              >
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center text-white text-xs ${
                    value.includes(o) ? "bg-primary-600 border-primary-600" : "border-[var(--color-border)]"
                  }`}
                >
                  {value.includes(o) && (
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                      <path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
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

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-info-bg)] text-[var(--color-border-focus)] px-2.5 py-0.5 text-xs font-medium">
      {label}
      <button onClick={onRemove} className="ml-0.5 hover:text-[var(--color-border-focus)] cursor-pointer">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </span>
  );
}

function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange: (m: ViewMode) => void }) {
  const modes: { key: ViewMode; icon: React.ReactNode; label: string }[] = [
    {
      key: "grid",
      label: "Grille",
      icon: (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
          <rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
          <rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
          <rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      ),
    },
    {
      key: "list",
      label: "Liste",
      icon: (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      key: "graph",
      label: "Graphe",
      icon: (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <circle cx="4" cy="4" r="2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="12" cy="6" r="2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="6" cy="12" r="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5.5 5.5l5 0M5 10.5l-0.5-5" stroke="currentColor" strokeWidth="1" />
        </svg>
      ),
    },
  ];

  return (
    <div className="flex items-center rounded-lg border border-[var(--color-border)] overflow-hidden">
      {modes.map((m) => (
        <button
          key={m.key}
          onClick={() => onChange(m.key)}
          title={m.label}
          className={`p-2 transition-colors cursor-pointer ${
            mode === m.key
              ? "bg-primary-600 text-white"
              : "text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface-hover)]"
          }`}
        >
          {m.icon}
        </button>
      ))}
    </div>
  );
}

export function KnowledgeExplorerPage() {
  const tags = useKnowledgeTags();
  const [filters, setFilters] = useState<KnowledgeFilters>({});
  const [sorts] = useState<KnowledgeSortField[]>([{ field: "updatedAt", direction: "desc" }]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [searchValue, setSearchValue] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [previewDoc, setPreviewDoc] = useState<KnowledgeDocumentItem | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const navigate = useNavigate();

  const { documents, allFiltered, loading, total, hasMore, loadMore } = useKnowledge({ filters, sorts });

  const handleSearch = useCallback((value: string) => {
    setSearchValue(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setFilters((f) => ({ ...f, search: value || undefined }));
    }, 300);
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleDocClick = useCallback(
    (id: string) => {
      const doc = documents.find((d) => d.id === id);
      if (doc) setPreviewDoc(doc);
    },
    [documents],
  );

  const handleGraphSelect = useCallback(
    (id: string) => {
      const doc = allFiltered.find((d) => d.id === id);
      if (doc) setPreviewDoc(doc);
    },
    [allFiltered],
  );

  const handleUpload = useCallback((_files: File[]) => {
    // API upload would go here
  }, []);

  const handleToggleTag = useCallback((tagId: string) => {
    setFilters((f) => {
      const tags = f.tags ?? [];
      return {
        ...f,
        tags: tags.includes(tagId) ? tags.filter((t) => t !== tagId) : [...tags, tagId],
      };
    });
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;

      if (e.key === "j") {
        e.preventDefault();
        setFocusedIdx((prev) => Math.min(prev + 1, documents.length - 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setFocusedIdx((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter" && focusedIdx >= 0 && focusedIdx < documents.length) {
        e.preventDefault();
        const doc = documents[focusedIdx];
        if (doc) setPreviewDoc(doc);
      } else if (e.key === "x" && focusedIdx >= 0 && focusedIdx < documents.length) {
        e.preventDefault();
        const doc = documents[focusedIdx];
        if (doc) toggleSelect(doc.id);
      } else if (e.key === "Escape") {
        if (previewDoc) setPreviewDoc(null);
        else if (selected.size > 0) setSelected(new Set());
        else setFocusedIdx(-1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [documents, focusedIdx, selected, previewDoc, toggleSelect]);

  const activeFilterChips = useMemo(() => {
    const chips: { label: string; remove: () => void }[] = [];
    filters.status?.forEach((s) =>
      chips.push({
        label: STATUS_LABELS[s],
        remove: () => setFilters((f) => ({ ...f, status: f.status?.filter((x) => x !== s) })),
      }),
    );
    filters.sourceType?.forEach((t) =>
      chips.push({
        label: SOURCE_TYPE_LABELS[t],
        remove: () => setFilters((f) => ({ ...f, sourceType: f.sourceType?.filter((x) => x !== t) })),
      }),
    );
    filters.tags?.forEach((tagId) => {
      const tag = tags.find((t) => t.id === tagId);
      chips.push({
        label: tag?.name ?? tagId,
        remove: () => setFilters((f) => ({ ...f, tags: f.tags?.filter((x) => x !== tagId) })),
      });
    });
    return chips;
  }, [filters]);

  const hasActiveFilters = activeFilterChips.length > 0 || !!filters.search;

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[1400px] mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">Base de connaissances</h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              {total} document{total !== 1 ? "s" : ""}
              {hasActiveFilters && " (filtrés)"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            <Button
              variant={showUpload ? "primary" : "secondary"}
              size="sm"
              onClick={() => setShowUpload(!showUpload)}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="mr-1.5">
                <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Ajouter
            </Button>
          </div>
        </div>

        {/* Upload zone */}
        <AnimatePresence>
          {showUpload && (
            <motion.div {...fadeIn} className="mb-6">
              <UploadZone onUpload={handleUpload} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filters */}
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <Input
                  type="text"
                  placeholder="Rechercher dans les documents..."
                  value={searchValue}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSearch(e.target.value)}
                  className="h-9"
                />
              </div>
              <MultiSelectDropdown
                label="Statut"
                options={["pending", "indexed", "archived", "failed"] as KnowledgeDocumentStatus[]}
                value={filters.status ?? []}
                onChange={(v) => setFilters((f) => ({ ...f, status: v.length ? v : undefined }))}
                renderOption={(o) => (
                  <span className="text-sm">{STATUS_LABELS[o as KnowledgeDocumentStatus]}</span>
                )}
              />
              <MultiSelectDropdown
                label="Source"
                options={["manual", "url", "upload", "generated"] as KnowledgeSourceType[]}
                value={filters.sourceType ?? []}
                onChange={(v) => setFilters((f) => ({ ...f, sourceType: v.length ? v : undefined }))}
                renderOption={(o) => (
                  <span className="text-sm">{SOURCE_TYPE_LABELS[o as KnowledgeSourceType]}</span>
                )}
              />
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFilters({});
                    setSearchValue("");
                  }}
                >
                  Effacer
                </Button>
              )}
            </div>

            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {activeFilterChips.map((chip, i) => (
                  <FilterChip key={i} label={chip.label} onRemove={chip.remove} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tags */}
        <div className="mb-6">
          <TagFilter tags={tags} selectedTags={filters.tags ?? []} onToggle={handleToggleTag} />
        </div>

        {/* Batch bar */}
        <AnimatePresence>
          {selected.size > 0 && (
            <motion.div
              {...fadeIn}
              className="mb-4 flex items-center gap-3 rounded-lg bg-[var(--color-info-bg)] border border-[var(--color-border-focus)]/30 px-4 py-2"
            >
              <span className="text-sm font-medium text-primary-800">
                {selected.size} sélectionné{selected.size > 1 ? "s" : ""}
              </span>
              <Button variant="secondary" size="sm">
                Archiver
              </Button>
              <Button variant="secondary" size="sm">
                Taguer
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                Désélectionner
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4 space-y-3">
                  <div className="h-4 w-3/4 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                  <div className="h-3 w-full bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                  <div className="h-3 w-1/2 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                  <div className="flex gap-2">
                    <div className="h-5 w-16 bg-[var(--color-bg-tertiary)] animate-pulse rounded-full" />
                    <div className="h-5 w-12 bg-[var(--color-bg-tertiary)] animate-pulse rounded-full" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="text-center py-16">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" className="mx-auto mb-4 text-[var(--color-text-tertiary)]">
              <path d="M38 6H10a4 4 0 00-4 4v28a4 4 0 004 4h28a4 4 0 004-4V10a4 4 0 00-4-4z" stroke="currentColor" strokeWidth="2" />
              <path d="M14 18h20M14 24h20M14 30h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <p className="text-[var(--color-text-secondary)]">Aucun document trouvé</p>
            <p className="text-sm text-[var(--color-text-tertiary)] mt-1">
              Ajoutez des documents ou modifiez vos filtres.
            </p>
          </div>
        ) : viewMode === "graph" ? (
          <KnowledgeGraph documents={allFiltered} onSelect={handleGraphSelect} />
        ) : (
          <>
            <motion.div
              {...listStagger}
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                  : "space-y-2"
              }
            >
              {documents.map((doc, i) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  selected={selected.has(doc.id)}
                  focused={focusedIdx === i}
                  onSelect={toggleSelect}
                  onClick={handleDocClick}
                />
              ))}
            </motion.div>

            {hasMore && (
              <div className="text-center mt-6">
                <Button variant="secondary" onClick={loadMore}>
                  Charger plus
                </Button>
              </div>
            )}
          </>
        )}

        {/* Keyboard shortcuts help */}
        <div className="mt-8 text-center text-[10px] text-[var(--color-text-tertiary)]">
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">j</kbd>/<kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">k</kbd> naviguer ·{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">Enter</kbd> aperçu ·{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">x</kbd> sélectionner ·{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">Esc</kbd> fermer
        </div>

        {/* Preview panel */}
        <DocumentPreview
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onNavigate={(id) => navigate(`/knowledge/${id}`)}
        />
      </motion.div>
    </TooltipProvider>
  );
}
