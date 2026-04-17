import { motion } from "framer-motion";
import { Card, CardContent, Tooltip, TooltipTrigger, TooltipContent } from "@orchestrix/ui";
import { cardHover } from "@orchestrix/ui";
import {
  STATUS_LABELS,
  STATUS_COLORS,
  SOURCE_TYPE_LABELS,
  type KnowledgeDocumentItem,
} from "../mock-data.js";

interface DocumentCardProps {
  doc: KnowledgeDocumentItem;
  selected: boolean;
  focused: boolean;
  onSelect: (id: string) => void;
  onClick: (id: string) => void;
}

function SourceTypeIcon({ type }: { type: string }) {
  const icons: Record<string, React.ReactNode> = {
    manual: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
        <path d="M13 2H3a1 1 0 00-1 1v10a1 1 0 001 1h10a1 1 0 001-1V3a1 1 0 00-1-1z" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M5 5h6M5 8h6M5 11h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    ),
    url: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
        <path d="M6.5 9.5a3.5 3.5 0 005-5M9.5 6.5a3.5 3.5 0 00-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    ),
    upload: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
        <path d="M8 10V3M5 5l3-3 3 3M3 11v2h10v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    generated: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
        <path d="M8 2l1.5 3.5L13 7l-3.5 1.5L8 12l-1.5-3.5L3 7l3.5-1.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
      </svg>
    ),
  };
  return icons[type] ?? null;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
}

export function DocumentCard({ doc, selected, focused, onSelect, onClick }: DocumentCardProps) {
  return (
    <motion.div {...cardHover}>
      <Card
        className={`cursor-pointer transition-all ${
          focused ? "ring-2 ring-primary-500" : ""
        } ${selected ? "bg-primary-50 border-primary-300" : ""}`}
        onClick={() => onClick(doc.id)}
      >
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelect(doc.id);
              }}
              className={`mt-0.5 w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center text-white text-xs cursor-pointer ${
                selected ? "bg-primary-600 border-primary-600" : "border-[var(--color-border)]"
              }`}
            >
              {selected && (
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                  <path d="M10 3L4.5 8.5L2 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Tooltip>
                  <TooltipTrigger>
                    <span className="text-[var(--color-text-tertiary)]">
                      <SourceTypeIcon type={doc.sourceType} />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{SOURCE_TYPE_LABELS[doc.sourceType]}</TooltipContent>
                </Tooltip>
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                  {doc.title}
                </h3>
              </div>

              {doc.summary && (
                <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2 mb-2">
                  {doc.summary}
                </p>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLORS[doc.status]}`}>
                  {STATUS_LABELS[doc.status]}
                </span>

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

              <div className="flex items-center justify-between mt-2 text-[10px] text-[var(--color-text-tertiary)]">
                <span>
                  {doc.createdByAgent ? doc.createdByAgent.name : "Utilisateur"} · {formatDate(doc.createdAt)}
                </span>
                {doc.chunkCount > 0 && (
                  <span>{doc.chunkCount} chunk{doc.chunkCount > 1 ? "s" : ""}</span>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
