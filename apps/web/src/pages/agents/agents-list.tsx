import { useMemo, useState, useCallback } from "react";
import { Link } from "react-router";
import { motion } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Agent } from "@orchestrix/shared";
import { apiFetch, ApiError } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import { useToast } from "../../components/toast-provider.js";

type AdapterType = "mock" | "claude" | "codex" | "gemini" | "http";

interface AgentsResponse {
  data: Agent[];
}

const ADAPTER_LABELS: Record<AdapterType, string> = {
  mock: "Mock (démo)",
  claude: "Claude",
  codex: "OpenAI",
  gemini: "Gemini",
  http: "HTTP",
};

const ADAPTER_BADGE: Record<AdapterType, string> = {
  mock: "bg-gray-500/10 text-gray-600",
  claude: "bg-orange-500/10 text-orange-600",
  codex: "bg-[var(--color-success-bg)] text-[var(--color-success)]",
  gemini: "bg-blue-500/10 text-blue-600",
  http: "bg-purple-500/10 text-purple-600",
};

function hasInlineKey(agent: Agent): boolean {
  const cfg = agent.adapterConfig as Record<string, unknown> | null;
  return !!(cfg && typeof cfg.apiKey === "string" && (cfg.apiKey as string).length > 0);
}

function modelOf(agent: Agent): string {
  const cfg = agent.adapterConfig as Record<string, unknown> | null;
  return typeof cfg?.model === "string" ? (cfg.model as string) : (agent.modelId ?? "—");
}

function AgentRow({
  agent,
  expanded,
  onToggle,
}: {
  agent: Agent;
  expanded: boolean;
  onToggle: () => void;
}) {
  const adapterType = (agent.adapterType ?? "mock") as AdapterType;
  const badgeClass = ADAPTER_BADGE[adapterType] ?? ADAPTER_BADGE.mock;

  return (
    <div className="border-b border-[var(--color-border)] last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--color-surface-hover)] transition-colors text-left"
      >
        <div className="w-7 h-7 rounded-md bg-[var(--color-bg-inset)] flex items-center justify-center text-[12px] font-medium text-[var(--color-text-secondary)]">
          {agent.icon ?? agent.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-[var(--color-text-primary)] truncate">
              {agent.name}
            </span>
            <span className="text-[10px] text-[var(--color-text-tertiary)] uppercase tracking-wider">
              {agent.role}
            </span>
          </div>
          {agent.title && (
            <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
              {agent.title}
            </p>
          )}
        </div>
        <span className={`text-[11px] px-1.5 py-0.5 rounded-md font-medium ${badgeClass}`}>
          {ADAPTER_LABELS[adapterType]}
        </span>
        <span className="text-[11px] text-[var(--color-text-tertiary)] font-mono hidden sm:inline">
          {modelOf(agent)}
        </span>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
            hasInlineKey(agent)
              ? "bg-[var(--color-success-bg)] text-[var(--color-success)]"
              : "bg-[var(--color-warning-bg)] text-[var(--color-warning)]"
          }`}
          title={
            hasInlineKey(agent)
              ? "Clé propre à l'agent"
              : "Utilise la clé de l'organisation (Settings)"
          }
        >
          {hasInlineKey(agent) ? "clé agent" : "clé org"}
        </span>
        <svg
          className={`w-4 h-4 text-[var(--color-text-tertiary)] transition-transform ${expanded ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {expanded && <AgentEditor agent={agent} />}
    </div>
  );
}

function AgentEditor({ agent }: { agent: Agent }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const orgId = useCurrentOrgId();

  const [adapterType, setAdapterType] = useState<AdapterType>(
    (agent.adapterType ?? "mock") as AdapterType,
  );
  const cfg = (agent.adapterConfig as Record<string, unknown> | null) ?? {};
  const [apiKey, setApiKey] = useState((cfg.apiKey as string) ?? "");
  const [model, setModel] = useState(
    (cfg.model as string) ?? agent.modelId ?? "",
  );
  const [autoTrigger, setAutoTrigger] = useState(
    agent.pulseConfig?.autoTriggerOnAssign ?? false,
  );

  const save = useMutation({
    mutationFn: () => {
      const nextConfig: Record<string, unknown> = { ...cfg };
      if (apiKey) nextConfig.apiKey = apiKey;
      else delete nextConfig.apiKey;
      if (model) nextConfig.model = model;
      else delete nextConfig.model;
      return apiFetch(`/api/v1/agents/${agent.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          adapterType,
          modelId: model || null,
          adapterConfig: nextConfig,
          pulseConfig: { autoTriggerOnAssign: autoTrigger },
        }),
      });
    },
    onSuccess: () => {
      toast({ variant: "success", title: "Agent sauvegardé" });
      queryClient.invalidateQueries({ queryKey: ["agents-list", orgId] });
    },
    onError: (err) => {
      toast({
        variant: "error",
        title: "Échec de la sauvegarde",
        description: err instanceof ApiError ? err.message : "Erreur inconnue",
      });
    },
  });

  return (
    <div className="px-4 py-4 bg-[var(--color-bg-inset)] border-t border-[var(--color-border)] space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
            Provider
          </label>
          <select
            value={adapterType}
            onChange={(e) => setAdapterType(e.target.value as AdapterType)}
            className="w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]"
          >
            <option value="mock">Mock (démo)</option>
            <option value="claude">Claude (Anthropic)</option>
            <option value="codex">OpenAI (GPT)</option>
            <option value="gemini">Gemini (Google)</option>
            <option value="http">HTTP générique</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
            Modèle
          </label>
          <input
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={
              adapterType === "claude"
                ? "claude-sonnet-4-20250514"
                : adapterType === "codex"
                  ? "gpt-4o"
                  : adapterType === "gemini"
                    ? "gemini-2.0-flash"
                    : "laisse vide"
            }
            className="w-full px-3 py-2 text-sm font-mono border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
          Clé API (optionnelle — fallback sur Settings puis variables d&apos;env)
        </label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Laisse vide pour utiliser la clé d'organisation"
          autoComplete="off"
          className="w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]"
        />
      </div>

      <label className="flex items-start gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={autoTrigger}
          onChange={(e) => setAutoTrigger(e.target.checked)}
          className="mt-0.5 w-4 h-4"
        />
        <span className="text-[var(--color-text-primary)]">
          Déclencher un pulse automatiquement à l&apos;assignation d&apos;une mission
        </span>
      </label>

      <div className="flex items-center gap-3 justify-end">
        <Link
          to={`/agents/${agent.id}`}
          className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
        >
          Configuration avancée →
        </Link>
        <button
          type="button"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="px-4 py-2 rounded-lg bg-[var(--color-border-focus)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {save.isPending ? "Sauvegarde..." : "Sauvegarder"}
        </button>
      </div>
    </div>
  );
}

export function AgentsListPage() {
  const orgId = useCurrentOrgId();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["agents-list", orgId],
    queryFn: () =>
      apiFetch<AgentsResponse>(
        `/api/v1/organisations/${orgId}/agents?limit=500`,
      ),
  });

  const agents = useMemo(() => {
    const list = data?.data ?? [];
    if (!filter.trim()) return list;
    const q = filter.toLowerCase();
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.title ?? "").toLowerCase().includes(q),
    );
  }, [data, filter]);

  const handleToggle = useCallback((id: string) => {
    setExpandedId((cur) => (cur === id ? null : id));
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8"
    >
      <div className="flex items-end justify-between mb-5 border-b border-[var(--color-border)] pb-4">
        <div>
          <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
            Agents
          </h1>
          <p className="text-[13px] text-[var(--color-text-secondary)] mt-0.5 max-w-xl">
            Provider LLM et clé API par agent. Vide →{" "}
            <Link to="/settings" className="underline text-[var(--color-border-focus)]">
              paramètres d&apos;organisation
            </Link>
            .
          </p>
        </div>
        <input
          type="search"
          placeholder="Rechercher…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-52 h-8 px-2.5 text-[13px] border border-[var(--color-border)] rounded-md bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-border-focus)]"
        />
      </div>

      {isLoading && (
        <div className="text-center py-12 text-[var(--color-text-secondary)]">
          Chargement…
        </div>
      )}

      {error && (
        <div className="text-center py-12 text-red-600">
          Erreur : {error instanceof Error ? error.message : "inconnue"}
        </div>
      )}

      {!isLoading && !error && agents.length === 0 && (
        <div className="text-center py-12 text-[var(--color-text-secondary)]">
          {filter
            ? "Aucun agent ne correspond à ta recherche."
            : "Aucun agent dans cette organisation."}
        </div>
      )}

      {!isLoading && agents.length > 0 && (
        <div className="border border-[var(--color-border)] rounded-lg overflow-hidden bg-[var(--color-bg-primary)]">
          {agents.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              expanded={expandedId === agent.id}
              onToggle={() => handleToggle(agent.id)}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}
