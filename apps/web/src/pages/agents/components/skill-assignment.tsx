import { useState, useEffect } from "react";
import { useAgentCapacites, type AgentCapaciteItem } from "../use-agent.js";
import { apiFetch } from "../../../lib/api.js";

interface AvailableCapacite {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: string;
  version: string;
  icon: string | null;
}

const TYPE_COLORS: Record<string, string> = {
  tool: "bg-blue-100 text-blue-800",
  knowledge: "bg-emerald-100 text-emerald-800",
  integration: "bg-purple-100 text-purple-800",
  template: "bg-amber-100 text-amber-800",
  custom: "bg-gray-100 text-gray-700",
};

function CapaciteRow({
  item,
  onRemove,
}: {
  item: AgentCapaciteItem;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border border-[var(--color-border)] rounded-lg group">
      <div className="flex items-center gap-3 min-w-0">
        {item.icon && (
          <span className="text-lg flex-shrink-0">{item.icon}</span>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
              {item.name}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${TYPE_COLORS[item.type] ?? TYPE_COLORS.custom}`}
            >
              {item.type}
            </span>
            <span className="text-[10px] text-[var(--color-text-tertiary)]">
              v{item.version}
            </span>
          </div>
          {item.description && (
            <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
              {item.description}
            </p>
          )}
        </div>
      </div>
      <button
        onClick={onRemove}
        className="opacity-0 group-hover:opacity-100 text-xs text-red-500 hover:text-red-700 transition-opacity px-2 py-1"
        title="Retirer"
      >
        Retirer
      </button>
    </div>
  );
}

function AddCapaciteModal({
  orgId,
  assigned,
  onAdd,
  onClose,
}: {
  orgId: string;
  assigned: AgentCapaciteItem[];
  onAdd: (id: string) => void;
  onClose: () => void;
}) {
  const [available, setAvailable] = useState<AvailableCapacite[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ data: AvailableCapacite[] }>(`/api/v1/organisations/${orgId}/capacites?limit=100`)
      .then((r) => setAvailable(r.data))
      .catch(() => setAvailable([]))
      .finally(() => setLoading(false));
  }, [orgId]);

  const assignedIds = new Set(assigned.map((c) => c.capaciteId));
  const filtered = available
    .filter((c) => !assignedIds.has(c.id))
    .filter(
      (c) =>
        !search ||
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.slug.toLowerCase().includes(search.toLowerCase()),
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-[var(--color-bg-primary)] rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[70vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)]">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Ajouter une capacite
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
              Aucune capacite disponible
            </p>
          )}
          <div className="flex flex-col gap-1">
            {filtered.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  onAdd(c.id);
                  onClose();
                }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-[var(--color-bg-tertiary)] transition-colors"
              >
                {c.icon && <span className="text-base">{c.icon}</span>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">
                      {c.name}
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${TYPE_COLORS[c.type] ?? TYPE_COLORS.custom}`}
                    >
                      {c.type}
                    </span>
                  </div>
                  {c.description && (
                    <p className="text-xs text-[var(--color-text-secondary)] truncate">
                      {c.description}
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

export function SkillAssignment({
  agentId,
  orgId,
}: {
  agentId: string;
  orgId: string;
}) {
  const { capacites, isLoading, assign, remove } =
    useAgentCapacites(agentId);
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Competences assignees
        </h2>
        <button
          onClick={() => setShowAdd(true)}
          className="text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors"
        >
          + Ajouter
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

      {!isLoading && capacites.length === 0 && (
        <p className="text-sm text-[var(--color-text-tertiary)] text-center py-6 border border-dashed border-[var(--color-border)] rounded-lg">
          Aucune competence assignee
        </p>
      )}

      {!isLoading && capacites.length > 0 && (
        <div className="flex flex-col gap-2">
          {capacites.map((c) => (
            <CapaciteRow
              key={c.capaciteId}
              item={c}
              onRemove={() => remove.mutate(c.capaciteId)}
            />
          ))}
        </div>
      )}

      {showAdd && (
        <AddCapaciteModal
          orgId={orgId}
          assigned={capacites}
          onAdd={(id) => assign.mutate(id)}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  );
}
