import { useParams, useNavigate } from "react-router";
import { motion } from "framer-motion";
import {
  Button,
  Card,
  CardContent,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition } from "@orchestrix/ui";
import { useKnowledgeDetail } from "./use-knowledge.js";
import {
  STATUS_LABELS,
  STATUS_COLORS,
  SOURCE_TYPE_LABELS,
} from "./mock-data.js";

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function KnowledgeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { document: doc, loading, error } = useKnowledgeDetail(id);

  if (loading) {
    return (
      <motion.div {...pageTransition} className="max-w-[900px] mx-auto px-6 py-8">
        <div className="space-y-4">
          <div className="h-8 w-1/2 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
          <div className="h-4 w-3/4 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
          <div className="h-64 w-full bg-[var(--color-bg-tertiary)] animate-pulse rounded-lg" />
        </div>
      </motion.div>
    );
  }

  if (error || !doc) {
    return (
      <motion.div {...pageTransition} className="max-w-[900px] mx-auto px-6 py-8 text-center">
        <p className="text-[var(--color-text-secondary)]">{error ?? "Document introuvable"}</p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => navigate("/knowledge/explorer")}>
          Retour à l'explorateur
        </Button>
      </motion.div>
    );
  }

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[900px] mx-auto px-6 py-8">
        {/* Back nav */}
        <button
          onClick={() => navigate("/knowledge/explorer")}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] mb-6 cursor-pointer"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="M10 4L6 8l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Retour
        </button>

        {/* Title & meta */}
        <div className="mb-6">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">{doc.title}</h1>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Button variant="secondary" size="sm">
                Modifier
              </Button>
              <Button variant="secondary" size="sm">
                Partager
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-3 mt-3 flex-wrap">
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[doc.status]}`}>
              {STATUS_LABELS[doc.status]}
            </span>
            <span className="text-xs text-[var(--color-text-tertiary)]">
              {SOURCE_TYPE_LABELS[doc.sourceType]}
            </span>
            {doc.language && (
              <span className="text-xs text-[var(--color-text-tertiary)] uppercase">{doc.language}</span>
            )}
            <span className="text-xs text-[var(--color-text-tertiary)]">·</span>
            <span className="text-xs text-[var(--color-text-tertiary)]">
              {doc.createdByAgent?.name ?? "Utilisateur"} · {formatDate(doc.createdAt)}
            </span>
          </div>

          {doc.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {doc.tags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border"
                  style={{ borderColor: tag.color, color: tag.color }}
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Summary */}
        {doc.summary && (
          <Card className="mb-6">
            <CardContent className="p-4">
              <h2 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                Résumé
              </h2>
              <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">{doc.summary}</p>
            </CardContent>
          </Card>
        )}

        {/* Content */}
        {doc.content && (
          <Card className="mb-6">
            <CardContent className="p-6">
              <div className="prose prose-sm max-w-none text-[var(--color-text-primary)] whitespace-pre-wrap">
                {doc.content}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Metadata grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
                Informations
              </h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Slug</dt>
                  <dd className="text-[var(--color-text-primary)] font-mono text-xs">{doc.slug}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Type MIME</dt>
                  <dd className="text-[var(--color-text-primary)]">{doc.mimeType ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Chunks</dt>
                  <dd className="text-[var(--color-text-primary)]">{doc.chunkCount}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Modèle</dt>
                  <dd className="text-[var(--color-text-primary)]">{doc.embeddingModel ?? "—"}</dd>
                </div>
                {doc.indexedAt && (
                  <div className="flex justify-between">
                    <dt className="text-[var(--color-text-tertiary)]">Indexé le</dt>
                    <dd className="text-[var(--color-text-primary)]">{formatDate(doc.indexedAt)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-tertiary)]">Modifié le</dt>
                  <dd className="text-[var(--color-text-primary)]">{formatDate(doc.updatedAt)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {doc.relatedDocuments.length > 0 && (
            <Card>
              <CardContent className="p-4">
                <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
                  Documents liés
                </h3>
                <div className="space-y-1">
                  {doc.relatedDocuments.map((rel) => (
                    <button
                      key={rel.id}
                      onClick={() => navigate(`/knowledge/${rel.id}`)}
                      className="flex items-center justify-between w-full px-3 py-2 rounded-md hover:bg-[var(--color-surface-hover)] text-left text-sm cursor-pointer"
                    >
                      <span className="text-[var(--color-text-primary)] truncate">{rel.title}</span>
                      <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                        <div className="w-16 h-1.5 rounded-full bg-[var(--color-bg-tertiary)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary-500"
                            style={{ width: `${rel.weight * 100}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[var(--color-text-tertiary)] w-8 text-right">
                          {Math.round(rel.weight * 100)}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {doc.sourceUrl && (
          <Card>
            <CardContent className="p-4">
              <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                Source
              </h3>
              <a
                href={doc.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary-600 hover:text-primary-700 break-all"
              >
                {doc.sourceUrl}
              </a>
            </CardContent>
          </Card>
        )}
      </motion.div>
    </TooltipProvider>
  );
}
