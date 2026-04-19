import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router";
import { useSearch, type SourceType, type SearchResult } from "./use-search.js";

const SOURCE_TYPES: { key: SourceType | null; label: string }[] = [
  { key: null, label: "Tout" },
  { key: "mission", label: "Missions" },
  { key: "comment", label: "Commentaires" },
  { key: "approval", label: "Approbations" },
  { key: "audit", label: "Audit" },
  { key: "document", label: "Documents" },
];

const SOURCE_COLORS: Record<SourceType, string> = {
  mission: "var(--color-info, #3b82f6)",
  comment: "var(--color-text-tertiary, #94a3b8)",
  approval: "var(--color-warning, #f59e0b)",
  audit: "var(--color-text-secondary, #64748b)",
  document: "var(--color-accent, #6366f1)",
};

function getNavigationTarget(result: SearchResult): string {
  switch (result.sourceType) {
    case "mission":
      return `/missions/${result.sourceId}`;
    case "comment":
      return `/missions/${result.parentId}#comment-${result.sourceId}`;
    case "approval":
      return `/governance`;
    case "audit":
      return `/audit`;
    case "document":
      return `/knowledge/explorer`;
    default:
      return "/";
  }
}

function SourceIcon({ type }: { type: SourceType }) {
  const color = SOURCE_COLORS[type];
  switch (type) {
    case "mission":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
        </svg>
      );
    case "comment":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
        </svg>
      );
    case "approval":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
        </svg>
      );
    case "audit":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
        </svg>
      );
    case "document":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
        </svg>
      );
  }
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const {
    query,
    setQuery,
    results,
    loading,
    searchTimeMs,
    sourceFilter,
    setSourceFilter,
    saveRecent,
    getRecent,
  } = useSearch();

  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setRecentSearches(getRecent());
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery("");
      setSelectedIndex(0);
      setSourceFilter(null);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [results]);

  const handleSelect = useCallback(
    (result: SearchResult) => {
      saveRecent(query);
      setOpen(false);
      navigate(getNavigationTarget(result));
    },
    [query, navigate, saveRecent],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" && results[selectedIndex]) {
        e.preventDefault();
        handleSelect(results[selectedIndex]);
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const keys = SOURCE_TYPES.map((s) => s.key);
        const currentIdx = keys.indexOf(sourceFilter);
        const nextIdx = (currentIdx + 1) % keys.length;
        setSourceFilter(keys[nextIdx]!);
      }
    },
    [results, selectedIndex, handleSelect, sourceFilter, setSourceFilter],
  );

  useEffect(() => {
    const selected = listRef.current?.querySelector("[data-selected='true']");
    selected?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]"
      onClick={() => setOpen(false)}
    >
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" />

      <div
        className="relative w-full max-w-xl rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--color-border)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-tertiary)" strokeWidth={2}>
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher partout..."
            className="flex-1 bg-transparent text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] text-sm outline-none"
          />
          {loading && (
            <div className="w-4 h-4 border-2 border-[var(--color-border)] border-t-[var(--color-border-focus)] rounded-full animate-spin" />
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-xs font-mono text-[var(--color-text-tertiary)] bg-[var(--color-bg-tertiary)] rounded border border-[var(--color-border)]">
            Esc
          </kbd>
        </div>

        {/* Source type filters */}
        <div className="flex gap-1 px-4 py-2 border-b border-[var(--color-border)] overflow-x-auto">
          {SOURCE_TYPES.map((st) => (
            <button
              key={st.key ?? "all"}
              onClick={() => setSourceFilter(st.key)}
              className={`px-2.5 py-1 text-xs rounded-full whitespace-nowrap transition-colors ${
                sourceFilter === st.key
                  ? "bg-[var(--color-border-focus)] text-white"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-80 overflow-y-auto">
          {query.length < 2 && recentSearches.length > 0 && (
            <div className="px-4 py-3">
              <p className="text-xs text-[var(--color-text-tertiary)] mb-2">Recherches recentes</p>
              {recentSearches.map((r) => (
                <button
                  key={r}
                  className="block w-full text-left px-2 py-1.5 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] rounded"
                  onClick={() => setQuery(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          {query.length >= 2 && !loading && results.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-[var(--color-text-tertiary)]">
              Aucun resultat pour "{query}"
            </div>
          )}

          {results.map((result, i) => (
            <button
              key={result.id}
              data-selected={i === selectedIndex}
              className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors ${
                i === selectedIndex
                  ? "bg-[var(--color-bg-tertiary)]"
                  : "hover:bg-[var(--color-bg-secondary)]"
              }`}
              onClick={() => handleSelect(result)}
              onMouseEnter={() => setSelectedIndex(i)}
            >
              <div className="mt-0.5 shrink-0">
                <SourceIcon type={result.sourceType} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                  {result.title}
                </div>
                <div className="text-xs text-[var(--color-text-tertiary)] mt-0.5 line-clamp-2">
                  {result.snippet}
                </div>
              </div>
              <span className="shrink-0 text-xs text-[var(--color-text-tertiary)] capitalize">
                {result.sourceType}
              </span>
            </button>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--color-border)] text-xs text-[var(--color-text-tertiary)]">
          <div className="flex gap-3">
            <span><kbd className="font-mono">↑↓</kbd> naviguer</span>
            <span><kbd className="font-mono">↵</kbd> ouvrir</span>
            <span><kbd className="font-mono">Tab</kbd> filtrer</span>
          </div>
          {results.length > 0 && (
            <span>{results.length} resultats en {searchTimeMs}ms</span>
          )}
        </div>
      </div>
    </div>
  );
}
