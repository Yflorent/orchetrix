import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@orchestrix/ui";
import { slideUp } from "@orchestrix/ui";
import {
  STATUS_LABELS,
  STATUS_COLORS,
  SOURCE_TYPE_LABELS,
  type KnowledgeDocumentItem,
} from "../mock-data.js";

interface DocumentPreviewProps {
  doc: KnowledgeDocumentItem | null;
  onClose: () => void;
  onNavigate: (id: string) => void;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function DocumentPreview({ doc, onClose, onNavigate }: DocumentPreviewProps) {
  return (
    <AnimatePresence>
      {doc && (
        <motion.div
          {...slideUp}
          className="fixed inset-y-0 right-0 w-[480px] bg-[var(--color-bg-primary)] border-l border-[var(--color-border)] shadow-2xl z-50 flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
            <h2 className="text-base font-semibold text-[var(--color-text-primary)] truncate pr-4">
              {doc.title}
            </h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => onNavigate(doc.id)}>
                Ouvrir
              </Button>
              <button
                onClick={onClose}
                className="p-1 rounded-md hover:bg-[var(--color-surface-hover)] text-[var(--color-text-tertiary)] cursor-pointer"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="px-5 py-4 space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[doc.status]}`}>
                  {STATUS_LABELS[doc.status]}
                </span>
                <span className="text-xs text-[var(--color-text-tertiary)]">
                  {SOURCE_TYPE_LABELS[doc.sourceType]}
                </span>
                {doc.language && (
                  <span className="text-xs text-[var(--color-text-tertiary)] uppercase">
                    {doc.language}
                  </span>
                )}
              </div>

              {doc.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {doc.tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium border"
                      style={{ borderColor: tag.color, color: tag.color }}
                    >
                      {tag.name}
                    </span>
                  ))}
                </div>
              )}

              {doc.summary && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Résumé
                  </h3>
                  <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">
                    {doc.summary}
                  </p>
                </div>
              )}

              {doc.content && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Contenu
                  </h3>
                  <div className="prose prose-sm max-w-none text-[var(--color-text-primary)] bg-[var(--color-bg-secondary)] rounded-lg p-4 text-sm leading-relaxed whitespace-pre-wrap font-mono">
                    {doc.content}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-xs text-[var(--color-text-tertiary)]">Créé par</span>
                  <p className="text-[var(--color-text-primary)]">
                    {doc.createdByAgent?.name ?? "Utilisateur"}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[var(--color-text-tertiary)]">Chunks</span>
                  <p className="text-[var(--color-text-primary)]">{doc.chunkCount}</p>
                </div>
                <div>
                  <span className="text-xs text-[var(--color-text-tertiary)]">Créé le</span>
                  <p className="text-[var(--color-text-primary)]">{formatDate(doc.createdAt)}</p>
                </div>
                <div>
                  <span className="text-xs text-[var(--color-text-tertiary)]">Modifié le</span>
                  <p className="text-[var(--color-text-primary)]">{formatDate(doc.updatedAt)}</p>
                </div>
                {doc.embeddingModel && (
                  <div className="col-span-2">
                    <span className="text-xs text-[var(--color-text-tertiary)]">Modèle d'embedding</span>
                    <p className="text-[var(--color-text-primary)]">{doc.embeddingModel}</p>
                  </div>
                )}
              </div>

              {doc.relatedDocuments.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                    Documents liés
                  </h3>
                  <div className="space-y-1">
                    {doc.relatedDocuments.map((rel) => (
                      <button
                        key={rel.id}
                        onClick={() => onNavigate(rel.id)}
                        className="flex items-center justify-between w-full px-3 py-2 rounded-md hover:bg-[var(--color-surface-hover)] text-left text-sm cursor-pointer"
                      >
                        <span className="text-[var(--color-text-primary)] truncate">{rel.title}</span>
                        <span className="text-[10px] text-[var(--color-text-tertiary)] ml-2 flex-shrink-0">
                          {Math.round(rel.weight * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {doc.sourceUrl && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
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
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
