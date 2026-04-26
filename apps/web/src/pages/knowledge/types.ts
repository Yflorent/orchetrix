export type KnowledgeDocumentStatus = "pending" | "indexed" | "archived" | "failed";
export type KnowledgeSourceType = "manual" | "url" | "upload" | "generated";

export interface KnowledgeTag {
  id: string;
  name: string;
  slug: string;
  color: string;
  description: string | null;
  documentCount: number;
}

export interface KnowledgeDocumentItem {
  id: string;
  title: string;
  slug: string;
  sourceType: KnowledgeSourceType;
  sourceUrl: string | null;
  mimeType: string | null;
  summary: string | null;
  content: string | null;
  language: string;
  status: KnowledgeDocumentStatus;
  chunkCount: number;
  embeddingModel: string | null;
  indexedAt: string | null;
  tags: KnowledgeTag[];
  createdByAgent: { id: string; name: string } | null;
  relatedDocuments: { id: string; title: string; weight: number }[];
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeFilters {
  status?: KnowledgeDocumentStatus[];
  sourceType?: KnowledgeSourceType[];
  tags?: string[];
  search?: string;
  language?: string;
}

export interface KnowledgeSortField {
  field: "title" | "createdAt" | "updatedAt" | "status";
  direction: "asc" | "desc";
}

export const STATUS_LABELS: Record<KnowledgeDocumentStatus, string> = {
  pending: "En attente",
  indexed: "Indexé",
  archived: "Archivé",
  failed: "Échec",
};

export const SOURCE_TYPE_LABELS: Record<KnowledgeSourceType, string> = {
  manual: "Manuel",
  url: "URL",
  upload: "Upload",
  generated: "Généré",
};

export const STATUS_COLORS: Record<KnowledgeDocumentStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  indexed: "bg-emerald-100 text-emerald-800",
  archived: "bg-gray-100 text-gray-700",
  failed: "bg-red-100 text-red-800",
};

export const SOURCE_TYPE_ICONS: Record<KnowledgeSourceType, string> = {
  manual: "M",
  url: "U",
  upload: "F",
  generated: "G",
};
