import { useState, useEffect } from "react";
import { useAgentKnowledge, type AgentKnowledgeItem } from "../use-agent.js";
import { apiFetch } from "../../../lib/api.js";

interface AvailableDocument {
  id: string;
  title: string;
  slug: string;
  sourceType: string;
  summary: string | null;
  status: string;
  chunkCount: number;
}

const SOURCE_COLORS: Record<string, string> = {
  manual: "bg-gray-100 text-gray-700",
  import: "bg-blue-100 text-blue-800",
  crawl: "bg-emerald-100 text-emerald-800",
  api: "bg-purple-100 text-purple-800",
};

const STATUS_ICONS: Record<string, string> = {
  indexed: "\u2713",
  pending: "\u25CB",
  failed: "\u2717",
};

function KnowledgeRow({
  item,
  onRemove,
}: {
  item: AgentKnowledgeItem;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border border-[var(--color-border)] rounded-lg group">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-lg flex-shrink-0">
          {item.status === "indexed" ? "\uD83D\uDCD7" : "\uD83D\uDCC4"}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
              {item.title}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${SOURCE_COLORS[item.sourceType] ?? SOURCE_COLORS.manual}`}
            >
              {item.sourceType}
            </span>
            <span className="text-[10px] text-[var(--color-text-tertiary)]">
              {item.permission}
            </span>
          </div>
          {item.summary && (
            <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
              {item.summary}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {item.chunkCount > 0 && (
          <span className="text-[10px] text-[var(--color-text-tertiary)]">
            {item.chunkCount} chunks
          </span>
        )}
        <button
          onClick={onRemove}
          className="opacity-0 group-hover:opacity-100 text-xs text-red-500 hover:text-red-700 transition-opacity px-2 py-1"
          title="Retirer"
        >
          Retirer
        </button>
      </div>
    </div>
  );
}

function AddKnowledgeModal({
  orgId,
  assigned,
  onAdd,
  onClose,
}: {
  orgId: string;
  assigned: AgentKnowledgeItem[];
  onAdd: (documentId: string) => void;
  onClose: () => void;
}) {
  const [available, setAvailable] = useState<AvailableDocument[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ data: AvailableDocument[] }>(`/api/v1/organisations/${orgId}/knowledge/documents?limit=100`)
      .then((r) => setAvailable(r.data))
      .catch(() => setAvailable([]))
      .finally(() => setLoading(false));
  }, [orgId]);

  const assignedIds = new Set(assigned.map((d) => d.documentId));
  const filtered = available
    .filter((d) => !assignedIds.has(d.id))
    .filter(
      (d) =>
        !search ||
        d.title.toLowerCase().includes(search.toLowerCase()) ||
        d.slug.toLowerCase().includes(search.toLowerCase()),
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-[var(--color-bg-primary)] rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[70vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)]">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Partager une base de connaissances
          </h3>
          <button
            onClick={onClose}
            className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] text-lg"
          >
            &times;
          </button>
        </div>
        <div className="px-4 py-2">
          <input
            type="text"
            placeholder="Rechercher..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
          />
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {loading && (
            <p className="text-xs text-[var(--color-text-tertiary)] py-4 text-center">
              Chargement...
            </p>
          )}
          {!loading && filtered.length === 0 && (
            <p className="text-xs text-[var(--color-text-tertiary)] py-4 text-center">
              Aucun document disponible
            </p>
          )}
          <div className="flex flex-col gap-1">
            {filtered.map((d) => (
              <button
                key={d.id}
                onClick={() => {
                  onAdd(d.id);
                  onClose();
                }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-[var(--color-bg-tertiary)] transition-colors"
              >
                <span className="text-base">
                  {d.status === "indexed" ? "\uD83D\uDCD7" : "\uD83D\uDCC4"}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">
                      {d.title}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${SOURCE_COLORS[d.sourceType] ?? SOURCE_COLORS.manual}`}
                    >
                      {d.sourceType}
                    </span>
                    <span className="text-[10px] text-[var(--color-text-tertiary)]">
                      {STATUS_ICONS[d.status] ?? ""} {d.status}
                    </span>
                  </div>
                  {d.summary && (
                    <p className="text-xs text-[var(--color-text-secondary)] truncate">
                      {d.summary}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function KnowledgeAssignment({
  agentId,
  orgId,
}: {
  agentId: string;
  orgId: string;
}) {
  const { documents, isLoading, share, unshare } = useAgentKnowledge(agentId);
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Bases de connaissances
        </h2>
        <button
          onClick={() => setShowAdd(true)}
          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
        >
          + Partager
        </button>
      </div>

      {isLoading && (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-14 bg-[var(--color-bg-tertiary)] rounded-lg animate-pulse"
            />
          ))}
        </div>
      )}

      {!isLoading && documents.length === 0 && (
        <p className="text-sm text-[var(--color-text-tertiary)] text-center py-6 border border-dashed border-[var(--color-border)] rounded-lg">
          Aucune base de connaissances partagee
        </p>
      )}

      {!isLoading && documents.length > 0 && (
        <div className="flex flex-col gap-2">
          {documents.map((d) => (
            <KnowledgeRow
              key={d.shareId}
              item={d}
              onRemove={() => unshare.mutate(d.shareId)}
            />
          ))}
        </div>
      )}

      {showAdd && (
        <AddKnowledgeModal
          orgId={orgId}
          assigned={documents}
          onAdd={(documentId) => share.mutate({ documentId })}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  );
}
