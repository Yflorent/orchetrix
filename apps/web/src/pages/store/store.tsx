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
import { useStore } from "./use-store.js";
import { CapabilityCard } from "./components/capability-card.js";
import { CapabilityPreview } from "./components/capability-preview.js";
import { CategoryFilter } from "./components/category-filter.js";
import {
  PRICING_LABELS,
  type StoreFilters,
  type StoreSortField,
  type CapabilityCategory,
  type PricingModel,
  type MarketplaceListingItem,
} from "./types.js";

type ViewMode = "grid" | "list";
type SortOption = StoreSortField["field"];

const SORT_LABELS: Record<SortOption, string> = {
  popularity: "Popularité",
  rating: "Note",
  newest: "Récent",
  name: "Nom",
};

const RATING_OPTIONS = [
  { value: 4.5, label: "4.5+" },
  { value: 4, label: "4+" },
  { value: 3.5, label: "3.5+" },
  { value: 3, label: "3+" },
];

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

export function StorePage() {
  const [filters, setFilters] = useState<StoreFilters>({});
  const [sort, setSort] = useState<StoreSortField>({ field: "popularity", direction: "desc" });
  const [searchValue, setSearchValue] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [previewListing, setPreviewListing] = useState<MarketplaceListingItem | null>(null);
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const navigate = useNavigate();

  const { listings, loading, total, hasMore, loadMore } = useStore({ filters, sort });

  const handleSearch = useCallback((value: string) => {
    setSearchValue(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setFilters((f) => ({ ...f, search: value || undefined }));
    }, 300);
  }, []);

  const handleCategoryToggle = useCallback((cat: CapabilityCategory) => {
    setFilters((f) => {
      const cats = f.categories ?? [];
      return {
        ...f,
        categories: cats.includes(cat) ? cats.filter((c) => c !== cat) : [...cats, cat],
      };
    });
  }, []);

  const handleCardClick = useCallback(
    (id: string) => {
      const item = listings.find((l) => l.id === id);
      if (item) setPreviewListing(item);
    },
    [listings],
  );

  const handleInstall = useCallback((_id: string) => {
    // API install would go here
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;

      if (e.key === "j") {
        e.preventDefault();
        setFocusedIdx((prev) => Math.min(prev + 1, listings.length - 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setFocusedIdx((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter" && focusedIdx >= 0 && focusedIdx < listings.length) {
        e.preventDefault();
        const item = listings[focusedIdx];
        if (item) setPreviewListing(item);
      } else if (e.key === "Escape") {
        if (previewListing) setPreviewListing(null);
        else setFocusedIdx(-1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [listings, focusedIdx, previewListing]);

  const activeFilterChips = useMemo(() => {
    const chips: { label: string; remove: () => void }[] = [];
    filters.categories?.forEach((c) =>
      chips.push({
        label: c.charAt(0).toUpperCase() + c.slice(1),
        remove: () => setFilters((f) => ({ ...f, categories: f.categories?.filter((x) => x !== c) })),
      }),
    );
    filters.pricing?.forEach((p) =>
      chips.push({
        label: PRICING_LABELS[p],
        remove: () => setFilters((f) => ({ ...f, pricing: f.pricing?.filter((x) => x !== p) })),
      }),
    );
    if (filters.minRating) {
      chips.push({
        label: `${filters.minRating}+ étoiles`,
        remove: () => setFilters((f) => ({ ...f, minRating: undefined })),
      });
    }
    if (filters.featured) {
      chips.push({
        label: "Mis en avant",
        remove: () => setFilters((f) => ({ ...f, featured: undefined })),
      });
    }
    return chips;
  }, [filters]);

  const hasActiveFilters = activeFilterChips.length > 0 || !!filters.search;

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[1400px] mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">Store de capacités</h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              {total} capacité{total !== 1 ? "s" : ""} disponible{total !== 1 ? "s" : ""}
              {hasActiveFilters && " (filtrées)"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            <Button variant="secondary" size="sm" onClick={() => navigate("/store/installed")}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="mr-1.5">
                <path d="M8 2v8M4 7l4 4 4-4M3 13h10" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Installées
            </Button>
          </div>
        </div>

        {/* Filters bar */}
        <Card className="mb-6">
          <CardContent className="p-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <Input
                  type="text"
                  placeholder="Rechercher des capacités..."
                  value={searchValue}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSearch(e.target.value)}
                  className="h-9"
                />
              </div>
              <MultiSelectDropdown
                label="Tarif"
                options={["free", "freemium", "paid", "enterprise"] as PricingModel[]}
                value={filters.pricing ?? []}
                onChange={(v) => setFilters((f) => ({ ...f, pricing: v.length ? v : undefined }))}
                renderOption={(o) => <span className="text-sm">{PRICING_LABELS[o]}</span>}
              />
              <div className="relative">
                <select
                  value={filters.minRating ?? ""}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      minRating: e.target.value ? Number(e.target.value) : undefined,
                    }))
                  }
                  className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 text-sm text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] cursor-pointer appearance-none pr-7"
                >
                  <option value="">Note min.</option>
                  {RATING_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => setFilters((f) => ({ ...f, featured: f.featured ? undefined : true }))}
                className={`h-9 rounded-md border px-3 text-sm font-medium transition-colors cursor-pointer ${
                  filters.featured
                    ? "bg-primary-600 text-white border-primary-600"
                    : "border-[var(--color-border)] text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)]"
                }`}
              >
                Mis en avant
              </button>

              {/* Sort */}
              <div className="ml-auto">
                <select
                  value={sort.field}
                  onChange={(e) => setSort({ field: e.target.value as SortOption, direction: "desc" })}
                  className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 text-sm text-[var(--color-text-primary)] cursor-pointer appearance-none pr-7"
                >
                  {(Object.keys(SORT_LABELS) as SortOption[]).map((s) => (
                    <option key={s} value={s}>
                      {SORT_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>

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

        {/* Categories */}
        <div className="mb-6">
          <CategoryFilter selected={filters.categories ?? []} onToggle={handleCategoryToggle} />
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex gap-3">
                    <div className="w-10 h-10 bg-[var(--color-bg-tertiary)] animate-pulse rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-4 w-3/4 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                      <div className="h-3 w-1/2 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                    </div>
                  </div>
                  <div className="h-3 w-full bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                  <div className="h-3 w-2/3 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                  <div className="flex gap-2">
                    <div className="h-5 w-20 bg-[var(--color-bg-tertiary)] animate-pulse rounded-full" />
                    <div className="h-5 w-14 bg-[var(--color-bg-tertiary)] animate-pulse rounded-full" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="text-center py-16">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" className="mx-auto mb-4 text-[var(--color-text-tertiary)]">
              <rect x="8" y="6" width="32" height="36" rx="4" stroke="currentColor" strokeWidth="2" />
              <path d="M16 18h16M16 24h16M16 30h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <p className="text-[var(--color-text-secondary)]">Aucune capacité trouvée</p>
            <p className="text-sm text-[var(--color-text-tertiary)] mt-1">
              Modifiez vos filtres pour voir plus de résultats.
            </p>
          </div>
        ) : (
          <>
            <motion.div
              {...listStagger}
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
                  : "space-y-2"
              }
            >
              {listings.map((listing, i) => (
                <CapabilityCard
                  key={listing.id}
                  listing={listing}
                  focused={focusedIdx === i}
                  onClick={handleCardClick}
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

        {/* Keyboard shortcuts */}
        <div className="mt-8 text-center text-[10px] text-[var(--color-text-tertiary)]">
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">j</kbd>/<kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">k</kbd> naviguer ·{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">Enter</kbd> aperçu ·{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--color-bg-tertiary)] font-mono">Esc</kbd> fermer
        </div>

        {/* Preview panel */}
        <CapabilityPreview
          listing={previewListing}
          onClose={() => setPreviewListing(null)}
          onInstall={handleInstall}
          onViewDetail={(id) => navigate(`/store/${id}`)}
        />
      </motion.div>
    </TooltipProvider>
  );
}
