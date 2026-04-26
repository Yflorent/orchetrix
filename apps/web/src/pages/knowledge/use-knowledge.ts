import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import type {
  KnowledgeDocumentItem,
  KnowledgeFilters,
  KnowledgeSortField,
  KnowledgeTag,
} from "./types.js";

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
  const orgId = useCurrentOrgId();
  const [page, setPage] = useState(0);

  const queryKey = ["knowledge", orgId, filters];

  const { data: allDocuments = [], isLoading: loading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.search) params.set("q", filters.search);
      if (filters.status?.length) params.set("status", filters.status.join(","));
      if (filters.sourceType?.length) params.set("sourceType", filters.sourceType.join(","));
      if (filters.tags?.length) params.set("tags", filters.tags.join(","));
      if (filters.language) params.set("language", filters.language);
      return apiFetch<{ data: KnowledgeDocumentItem[] }>(
        `/api/v1/organisations/${orgId}/knowledge?${params}`,
      ).then((res) => res.data).catch(() => []);
    },
  });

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
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    total: allFiltered.length,
    hasMore,
    loadMore: () => setPage((p) => p + 1),
    refresh: () => { setPage(0); refetch(); },
  };
}

export function useKnowledgeDetail(id: string | undefined) {
  const { data: document = null, isLoading: loading, error } = useQuery({
    queryKey: ["knowledge-detail", id],
    queryFn: () => apiFetch<KnowledgeDocumentItem>(`/api/v1/knowledge/${id}`),
    enabled: !!id,
  });

  return {
    document,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
  };
}

export function useKnowledgeTags() {
  const orgId = useCurrentOrgId();
  const { data: tags = [] } = useQuery({
    queryKey: ["knowledge-tags", orgId],
    queryFn: () =>
      apiFetch<{ data: KnowledgeTag[] } | KnowledgeTag[]>(
        `/api/v1/organisations/${orgId}/knowledge/tags`,
      )
        .then((res) => (Array.isArray(res) ? res : res.data ?? []))
        .catch(() => []),
    staleTime: 60_000,
  });
  return tags;
}
