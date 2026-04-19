import { useState, useEffect, useRef } from "react";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

export type SourceType = "mission" | "comment" | "approval" | "audit" | "document";

export interface SearchResult {
  id: string;
  sourceType: SourceType;
  sourceId: string;
  parentId: string | null;
  title: string;
  snippet: string;
  score: number;
  metadata: Record<string, unknown>;
  sourceCreatedAt: string | null;
}

interface SearchResponse {
  results: SearchResult[];
  query: string;
  totalEstimate: number;
  searchTimeMs: number;
}

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;
const RECENT_KEY = "orchestrix-recent-searches";
const MAX_RECENT = 5;

export function useSearch() {
  const orgId = useCurrentOrgId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTimeMs, setSearchTimeMs] = useState(0);
  const [sourceFilter, setSourceFilter] = useState<SourceType | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (query.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    timerRef.current = setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      abortRef.current = new AbortController();

      try {
        const body: Record<string, unknown> = { query, limit: 20 };
        if (sourceFilter) body.sourceTypes = [sourceFilter];

        const data = await apiFetch<SearchResponse>(
          `/api/v1/organisations/${orgId}/search`,
          {
            method: "POST",
            body: JSON.stringify(body),
            signal: abortRef.current.signal,
          },
        );

        setResults(data.results);
        setSearchTimeMs(data.searchTimeMs);
      } catch (err: unknown) {
        if (err instanceof Error && err.name !== "AbortError") {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query, orgId, sourceFilter]);

  function saveRecent(q: string) {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const recent: string[] = raw ? JSON.parse(raw) : [];
      const filtered = recent.filter((r) => r !== q);
      filtered.unshift(q);
      localStorage.setItem(RECENT_KEY, JSON.stringify(filtered.slice(0, MAX_RECENT)));
    } catch {}
  }

  function getRecent(): string[] {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  return {
    query,
    setQuery,
    results,
    loading,
    searchTimeMs,
    sourceFilter,
    setSourceFilter,
    saveRecent,
    getRecent,
  };
}
