import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  generateMockDocuments,
  type KnowledgeDocumentItem,
  type KnowledgeFilters,
  type KnowledgeSortField,
} from "./mock-data.js";

interface UseKnowledgeParams {
  filters: KnowledgeFilters;
  sorts: KnowledgeSortField[];
}

interface UseKnowledgeResult {
  documents: KnowledgeDocumentItem[];
  allFiltered: KnowledgeDocumentItem[];
  loading: boolean;
  error: string | null;
  total: number;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
}

const PAGE_SIZE = 20;

export function useKnowledge({ filters, sorts }: UseKnowledgeParams): UseKnowledgeResult {
  const [allDocuments, setAllDocuments] = useState<KnowledgeDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const mockRef = useRef<KnowledgeDocumentItem[]>([]);

  const fetchDocuments = useCallback(() => {
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (filters.search) params.set("q", filters.search);
    if (filters.status?.length) params.set("status", filters.status.join(","));
    if (filters.sourceType?.length) params.set("sourceType", filters.sourceType.join(","));
    if (filters.tags?.length) params.set("tags", filters.tags.join(","));
    if (filters.language) params.set("language", filters.language);

    fetch(`/api/v1/organisations/default/knowledge?${params}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<{ data: KnowledgeDocumentItem[] }>;
      })
      .then((data) => {
        setAllDocuments(data.data);
        setLoading(false);
      })
      .catch(() => {
        if (!mockRef.current.length) {
          mockRef.current = generateMockDocuments(30);
        }
        setAllDocuments(mockRef.current);
        setLoading(false);
      });
  }, [filters]);

  useEffect(() => {
    fetchDocuments();
    setPage(0);
  }, [fetchDocuments]);

  const allFiltered = useMemo(() => {
    let result = [...allDocuments];

    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.summary?.toLowerCase().includes(q) ||
          d.tags.some((t) => t.name.toLowerCase().includes(q)),
      );
    }
    if (filters.status?.length) {
      result = result.filter((d) => filters.status!.includes(d.status));
    }
    if (filters.sourceType?.length) {
      result = result.filter((d) => filters.sourceType!.includes(d.sourceType));
    }
    if (filters.tags?.length) {
      result = result.filter((d) => d.tags.some((t) => filters.tags!.includes(t.id)));
    }

    for (const sort of [...sorts].reverse()) {
      result.sort((a, b) => {
        let cmp = 0;
        if (sort.field === "title") cmp = a.title.localeCompare(b.title, "fr");
        else if (sort.field === "createdAt") cmp = a.createdAt.localeCompare(b.createdAt);
        else if (sort.field === "updatedAt") cmp = a.updatedAt.localeCompare(b.updatedAt);
        else if (sort.field === "status") cmp = a.status.localeCompare(b.status);
        return sort.direction === "desc" ? -cmp : cmp;
      });
    }

    return result;
  }, [allDocuments, filters, sorts]);

  const documents = useMemo(() => allFiltered.slice(0, (page + 1) * PAGE_SIZE), [allFiltered, page]);
  const hasMore = documents.length < allFiltered.length;

  return {
    documents,
    allFiltered,
    loading,
    error,
    total: allFiltered.length,
    hasMore,
    loadMore: () => setPage((p) => p + 1),
    refresh: fetchDocuments,
  };
}

export function useKnowledgeDetail(id: string | undefined) {
  const [document, setDocument] = useState<KnowledgeDocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mockRef = useRef<KnowledgeDocumentItem[]>([]);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError("Identifiant document manquant");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/v1/knowledge/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<KnowledgeDocumentItem>;
      })
      .then((data) => {
        if (!cancelled) {
          setDocument(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (!mockRef.current.length) {
            mockRef.current = generateMockDocuments(30);
          }
          const found = mockRef.current.find((d) => d.id === id) ?? mockRef.current[0] ?? null;
          setDocument(found);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return { document, loading, error };
}
