import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import { useCreateConversation } from "./use-mesh.js";

interface AgentOption {
  id: string;
  name: string;
  role: string;
  status: string;
}

interface Props {
  onClose: () => void;
  onCreated: (id: string) => void;
}

export function CreateConversationDialog({ onClose, onCreated }: Props) {
  const orgId = useCurrentOrgId();
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const createConversation = useCreateConversation();

  const { data: agentsData } = useQuery({
    queryKey: ["mesh-agents", orgId],
    queryFn: () =>
      apiFetch<{ data: AgentOption[] } | AgentOption[]>(
        `/api/v1/organisations/${orgId}/agents?limit=100`,
      ).then((r) => (Array.isArray(r) ? r : r.data ?? [])),
    enabled: !!orgId,
  });

  const agents = agentsData ?? [];

  const toggleAgent = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = () => {
    if (!title.trim() || selected.size < 2) return;
    createConversation.mutate(
      {
        title: title.trim(),
        participants: Array.from(selected).map((agentId) => ({ agentId })),
      },
      {
        onSuccess: (data) => onCreated(data.id),
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-[var(--color-bg-primary)] rounded-xl shadow-xl w-full max-w-md mx-4 border border-[var(--color-border)]">
        <div className="p-5 border-b border-[var(--color-border)]">
          <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">
            New Conversation
          </h3>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Select 2+ agents to start a conversation
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1">
              Topic
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Deploy strategy for v2.1"
              className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-2">
              Agents ({selected.size} selected)
            </label>
            <div className="max-h-48 overflow-y-auto space-y-1 border border-[var(--color-border)] rounded-lg p-2">
              {agents.length === 0 ? (
                <div className="text-sm text-[var(--color-text-secondary)] p-2">
                  No agents found
                </div>
              ) : (
                agents.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => toggleAgent(a.id)}
                    className={`w-full text-left flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      selected.has(a.id)
                        ? "bg-[var(--color-accent-blue)]/10 border border-[var(--color-accent-blue)]"
                        : "hover:bg-[var(--color-bg-hover)]"
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                      style={{
                        backgroundColor: selected.has(a.id)
                          ? "var(--color-accent-blue)"
                          : "var(--color-accent-purple)",
                      }}
                    >
                      {a.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-medium text-[var(--color-text-primary)]">{a.name}</div>
                      <div className="text-xs text-[var(--color-text-secondary)]">{a.role}</div>
                    </div>
                    {selected.has(a.id) && (
                      <svg className="w-5 h-5 ml-auto text-[var(--color-accent-blue)]" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-[var(--color-border)] flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg border border-[var(--color-border)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!title.trim() || selected.size < 2 || createConversation.isPending}
            className="px-4 py-2 text-sm rounded-lg bg-[var(--color-accent-blue)] text-white font-medium disabled:opacity-50 hover:opacity-90 transition-opacity"
          >
            {createConversation.isPending ? "Creating..." : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
