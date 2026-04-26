import { useState, useCallback, useEffect } from "react";
import { useSettings, type ApiKeyEntry, type CredentialType } from "./use-settings.js";
import { apiFetch, ApiError } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

const PROVIDERS = [
  {
    id: "anthropic",
    name: "Anthropic",
    description: "Claude models (Opus, Sonnet, Haiku)",
    placeholder: "sk-ant-api03-...",
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4, GPT-3.5 et DALL-E",
    placeholder: "sk-...",
  },
  {
    id: "google",
    name: "Google AI",
    description: "Gemini models",
    placeholder: "AIza...",
  },
  {
    id: "custom",
    name: "Custom HTTP",
    description: "Provider HTTP compatible OpenAI",
    placeholder: "your-api-key",
    hasBaseUrl: true,
  },
] as const;

interface AddKeyFormState {
  provider: string;
  apiKey: string;
  label: string;
  baseUrl: string;
  credentialType: CredentialType;
}

const INITIAL_FORM: AddKeyFormState = {
  provider: "anthropic",
  apiKey: "",
  label: "",
  baseUrl: "",
  credentialType: "api_key",
};

function ProviderIcon({ provider }: { provider: string }) {
  const normalized = provider === "anthropic-oauth" ? "anthropic" : provider;
  const colors: Record<string, string> = {
    anthropic: "bg-orange-500/10 text-orange-500",
    openai: "bg-emerald-500/10 text-emerald-500",
    google: "bg-blue-500/10 text-blue-500",
    custom: "bg-purple-500/10 text-purple-500",
  };
  const labels: Record<string, string> = {
    anthropic: "A",
    openai: "O",
    google: "G",
    custom: "C",
  };

  return (
    <div
      className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm ${colors[normalized] ?? "bg-gray-500/10 text-gray-500"}`}
    >
      {labels[normalized] ?? "?"}
    </div>
  );
}

function KeyCard({
  entry,
  onDelete,
  deleting,
}: {
  entry: ApiKeyEntry;
  onDelete: (provider: string) => void;
  deleting: boolean;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lookupId = entry.provider === "anthropic-oauth" ? "anthropic" : entry.provider;
  const providerInfo = PROVIDERS.find((p) => p.id === lookupId);
  const isOAuth = entry.credentialType === "oauth";

  return (
    <div className="flex items-center gap-4 p-4 rounded-xl bg-[var(--color-bg-primary)] border border-[var(--color-border)] hover:border-[var(--color-border-focus)] transition-colors">
      <ProviderIcon provider={entry.provider} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[var(--color-text-primary)]">
            {entry.label || providerInfo?.name || entry.provider}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]">
            {lookupId}
          </span>
          {isOAuth && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-500 font-medium">
              OAuth
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 mt-1 text-sm text-[var(--color-text-secondary)]">
          <span className="font-mono">{entry.maskedKey}</span>
          {entry.baseUrl && (
            <span className="truncate max-w-[200px]">{entry.baseUrl}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {confirmDelete ? (
          <>
            <button
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-1.5 text-xs rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition-colors"
            >
              Annuler
            </button>
            <button
              onClick={() => onDelete(entry.provider)}
              disabled={deleting}
              className="px-3 py-1.5 text-xs rounded-lg bg-[var(--color-danger-bg)] text-[var(--color-danger)] hover:bg-red-500/20 transition-colors disabled:opacity-50"
            >
              {deleting ? "Suppression..." : "Confirmer"}
            </button>
          </>
        ) : (
          <button
            onClick={() => setConfirmDelete(true)}
            className="p-2 rounded-lg text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
            title="Supprimer"
          >
            <svg
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
              className="w-4 h-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

interface CliAuthStatus {
  provider: "claude" | "codex" | "gemini";
  installed: boolean;
  version: string | null;
  loggedIn: boolean | null;
  authMethod: string | null;
  subscriptionType: string | null;
  error: string | null;
}

function StatusBadge({ status }: { status: CliAuthStatus | null }) {
  if (!status) {
    return <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-bg-tertiary)] text-[var(--color-text-tertiary)] font-medium">…</span>;
  }
  if (!status.installed) {
    return <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-warning-bg)] text-[var(--color-warning)] font-medium">Non installé</span>;
  }
  if (status.loggedIn === false) {
    return <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-danger-bg)] text-[var(--color-danger)] font-medium">Pas connecté</span>;
  }
  if (status.loggedIn === true) {
    const label = status.subscriptionType
      ? `Pro · ${status.subscriptionType}`
      : status.authMethod
        ? `✓ ${status.authMethod}`
        : "✓ Connecté";
    return <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-success-bg)] text-[var(--color-success)] font-medium">{label}</span>;
  }
  // Installed but loggedIn is null (probe unavailable) — assume ok.
  return <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-success-bg)] text-[var(--color-success)] font-medium">Installé</span>;
}

function SubscriptionToggle({
  id,
  label,
  command,
  loginHint,
  checked,
  onChange,
  status,
}: {
  id: string;
  label: string;
  command: string;
  loginHint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  status: CliAuthStatus | null;
}) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={status ? !status.installed : false}
        className="mt-0.5 w-4 h-4 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      />
      <div className="flex-1">
        <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)] cursor-pointer">
          {label}
          <StatusBadge status={status} />
          {status?.version && (
            <span className="text-[10px] text-[var(--color-text-tertiary)] font-mono">{status.version}</span>
          )}
        </label>
        <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
          Spawn <code>{command}</code> pour chaque pulse. Prérequis&nbsp;:{" "}
          <code>{command} --version</code> accessible et <code>{loginHint}</code>{" "}
          effectué.
        </p>
      </div>
    </div>
  );
}

type LlmProvider = "anthropic" | "openai" | "google";

interface LlmSettings {
  preferred: LlmProvider | null;
  model: string | null;
  useClaudeCli?: boolean;
  useCodexCli?: boolean;
  useGeminiCli?: boolean;
}

function PreferredLlmCard({ keys }: { keys: ApiKeyEntry[] }) {
  const orgId = useCurrentOrgId();
  const [preferred, setPreferred] = useState<LlmProvider | "">("");
  const [model, setModel] = useState("");
  const [useClaudeCli, setUseClaudeCli] = useState(false);
  const [useCodexCli, setUseCodexCli] = useState(false);
  const [useGeminiCli, setUseGeminiCli] = useState(false);
  const [initial, setInitial] = useState<LlmSettings>({
    preferred: null,
    model: null,
    useClaudeCli: false,
    useCodexCli: false,
    useGeminiCli: false,
  });
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [cliStatuses, setCliStatuses] = useState<Record<string, CliAuthStatus> | null>(null);

  useEffect(() => {
    apiFetch<LlmSettings>(`/api/v1/organisations/${orgId}/settings/llm`)
      .then((data) => {
        setInitial(data);
        setPreferred((data.preferred as LlmProvider | null) ?? "");
        setModel(data.model ?? "");
        setUseClaudeCli(data.useClaudeCli ?? false);
        setUseCodexCli(data.useCodexCli ?? false);
        setUseGeminiCli(data.useGeminiCli ?? false);
      })
      .catch(() => {});
    apiFetch<{ data: CliAuthStatus[] }>(`/api/v1/organisations/${orgId}/cli-auth-status`)
      .then((res) => {
        const map: Record<string, CliAuthStatus> = {};
        for (const s of res.data) map[s.provider] = s;
        setCliStatuses(map);
      })
      .catch(() => setCliStatuses({}));
  }, [orgId]);

  const dirty =
    preferred !== (initial.preferred ?? "") ||
    model !== (initial.model ?? "") ||
    useClaudeCli !== (initial.useClaudeCli ?? false) ||
    useCodexCli !== (initial.useCodexCli ?? false) ||
    useGeminiCli !== (initial.useGeminiCli ?? false);

  // An OAuth token for Claude lives under the `anthropic-oauth` slug but still
  // satisfies the `anthropic` preferred-provider requirement. We group both
  // flavours under the underlying provider so the dropdown reflects reality.
  const keysByProvider = keys.reduce<Record<string, ApiKeyEntry[]>>((acc, k) => {
    const base = k.provider === "anthropic-oauth" ? "anthropic" : k.provider;
    (acc[base] ??= []).push(k);
    return acc;
  }, {});
  const providersWithKey = new Set(Object.keys(keysByProvider));
  const credentialLabel = (provider: LlmProvider): string => {
    const entries = keysByProvider[provider];
    if (!entries || entries.length === 0) return "• clé manquante";
    const kinds = new Set(entries.map((e) => e.credentialType));
    if (kinds.has("oauth") && kinds.has("api_key")) return "• OAuth + API ✓";
    if (kinds.has("oauth")) return "• OAuth ✓";
    return "• clé ✓";
  };

  const trimmedModel = model.trim();
  const modelInvalid =
    trimmedModel.length > 0 && (trimmedModel.length < 5 || !/[-/.]/.test(trimmedModel));

  const handleSave = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const data = await apiFetch<LlmSettings>(
        `/api/v1/organisations/${orgId}/settings/llm`,
        {
          method: "PUT",
          body: JSON.stringify({
            preferred: preferred || null,
            model: trimmedModel || null,
            useClaudeCli,
            useCodexCli,
            useGeminiCli,
          }),
        },
      );
      setInitial(data);
      setModel(data.model ?? "");
      setUseClaudeCli(data.useClaudeCli ?? false);
      setUseCodexCli(data.useCodexCli ?? false);
      setUseGeminiCli(data.useGeminiCli ?? false);
      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(null), 3_000);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Échec de la sauvegarde.",
      );
    } finally {
      setSaving(false);
    }
  }, [orgId, preferred, trimmedModel, useClaudeCli, useCodexCli, useGeminiCli]);

  return (
    <section className="mb-10">
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">
        LLM par défaut de l&apos;organisation
      </h2>
      <p className="text-sm text-[var(--color-text-secondary)] mb-4">
        Le provider préféré est utilisé par les agents qui n&apos;ont pas de clé
        propre. Ordre de résolution :
        <strong> clé de l&apos;agent → clé du provider de son adapter → provider
        préféré ci-dessous → autres providers configurés → variables d&apos;environnement</strong>.
      </p>
      <div className="border border-[var(--color-border)] rounded-lg p-5 bg-[var(--color-bg-primary)] space-y-4">
        <div>
          <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
            Provider préféré
          </label>
          <select
            value={preferred}
            onChange={(e) => setPreferred(e.target.value as LlmProvider | "")}
            className="w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)]"
          >
            <option value="">Aucun (n&apos;utiliser que les clés par agent)</option>
            <option value="anthropic">
              Anthropic (Claude) {credentialLabel("anthropic")}
            </option>
            <option value="openai">
              OpenAI (GPT) {credentialLabel("openai")}
            </option>
            <option value="google">
              Google (Gemini) {credentialLabel("google")}
            </option>
          </select>
          {preferred && !providersWithKey.has(preferred) && !useClaudeCli && (
            <p className="text-xs text-amber-600 mt-1.5">
              Aucune clé pour ce provider. Ajoute-la plus bas dans « Clés API »
              avant de l&apos;utiliser.
            </p>
          )}
        </div>

        <div className="border border-[var(--color-border)] rounded-md p-3 bg-[var(--color-bg-inset)] space-y-3">
          <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
            Utiliser mes abonnements (CLI local)
          </p>
          <SubscriptionToggle
            id="use-claude-cli"
            label="Claude Pro / Max"
            command="claude"
            loginHint="claude login"
            checked={useClaudeCli}
            onChange={setUseClaudeCli}
            status={cliStatuses?.claude ?? null}
          />
          <SubscriptionToggle
            id="use-codex-cli"
            label="OpenAI Codex / ChatGPT"
            command="codex"
            loginHint="codex login"
            checked={useCodexCli}
            onChange={setUseCodexCli}
            status={cliStatuses?.codex ?? null}
          />
          <SubscriptionToggle
            id="use-gemini-cli"
            label="Google Gemini"
            command="gemini"
            loginHint="gemini (première fois)"
            checked={useGeminiCli}
            onChange={setUseGeminiCli}
            status={cliStatuses?.gemini ?? null}
          />
          {(useClaudeCli || useCodexCli || useGeminiCli) && (
            <p className="text-xs text-[var(--color-border-focus)]">
              Les modes CLI actifs prennent le pas sur les clés API /
              tokens OAuth stockés ci-dessous pour les providers concernés.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
            Modèle par défaut (optionnel)
          </label>
          <input
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={
              preferred === "anthropic"
                ? "claude-sonnet-4-20250514"
                : preferred === "openai"
                  ? "gpt-4o"
                  : preferred === "google"
                    ? "gemini-2.0-flash"
                    : "Laisse vide pour le modèle par défaut"
            }
            className="w-full px-3 py-2 text-sm font-mono border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)]"
          />
          {modelInvalid && (
            <p className="text-xs text-amber-600 mt-1.5">
              Slug de modèle invalide. Laisse vide pour utiliser la valeur par
              défaut du provider, ou saisis un identifiant complet (ex:
              claude-sonnet-4-20250514).
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 justify-end">
          {error && <span className="text-sm text-red-600">{error}</span>}
          {savedAt && <span className="text-sm text-green-600">Sauvegardé</span>}
          <button
            onClick={handleSave}
            disabled={!dirty || saving || modelInvalid}
            className="px-4 py-2 rounded-lg bg-[var(--color-border-focus)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {saving ? "Sauvegarde..." : "Sauvegarder"}
          </button>
        </div>
      </div>
    </section>
  );
}

interface QuotaWindow {
  label: string;
  usedPercent: number | null;
  resetsAt: string | null;
  valueLabel: string | null;
  detail: string | null;
}

interface QuotaResponse {
  ok: boolean;
  source: "vault-oauth" | "local-cli" | null;
  windows: QuotaWindow[];
  error: string | null;
}

function QuotaBar({ pct }: { pct: number | null }) {
  if (pct == null) {
    return (
      <div className="h-1.5 rounded-full bg-[var(--color-bg-tertiary)]" />
    );
  }
  const color =
    pct >= 90
      ? "bg-[var(--color-danger)]"
      : pct >= 70
        ? "bg-[var(--color-warning)]"
        : "bg-[var(--color-border-focus)]";
  return (
    <div className="h-1.5 rounded-full bg-[var(--color-bg-tertiary)] overflow-hidden">
      <div className={`h-full ${color}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

function formatResets(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function AnthropicQuotaCard() {
  const orgId = useCurrentOrgId();
  const [data, setData] = useState<QuotaResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    setLoading(true);
    apiFetch<QuotaResponse>(`/api/v1/organisations/${orgId}/quotas/anthropic`)
      .then((res) => setData(res))
      .catch((err) => setData({ ok: false, source: null, windows: [], error: err instanceof Error ? err.message : "Erreur inconnue" }))
      .finally(() => setLoading(false));
  }, [orgId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <section className="mb-10">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
          Quotas Anthropic (live)
        </h2>
        <button
          onClick={refresh}
          className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          disabled={loading}
        >
          {loading ? "…" : "Rafraîchir"}
        </button>
      </div>
      <p className="text-sm text-[var(--color-text-secondary)] mb-4">
        Fenêtres de consommation retournées par{" "}
        <code>api.anthropic.com/api/oauth/usage</code>. Nécessite un token OAuth
        (vault ou <code>claude login</code> local).
      </p>
      <div className="border border-[var(--color-border)] rounded-lg p-5 bg-[var(--color-bg-primary)]">
        {!data && loading && (
          <div className="text-sm text-[var(--color-text-tertiary)]">Chargement…</div>
        )}
        {data && !data.ok && (
          <div className="text-sm text-[var(--color-text-secondary)]">
            {data.error ?? "Quotas indisponibles."}
          </div>
        )}
        {data && data.ok && (
          <div className="space-y-4">
            {data.source && (
              <p className="text-[11px] uppercase tracking-wider text-[var(--color-text-tertiary)]">
                Source : {data.source === "vault-oauth" ? "Token vault" : "claude CLI local"}
              </p>
            )}
            {data.windows.length === 0 && (
              <p className="text-sm text-[var(--color-text-tertiary)]">
                Aucune fenêtre retournée par Anthropic.
              </p>
            )}
            {data.windows.map((w) => (
              <div key={w.label}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-[var(--color-text-primary)]">{w.label}</span>
                  <span className="text-[var(--color-text-secondary)] tabular-nums">
                    {w.valueLabel ?? (w.usedPercent != null ? `${w.usedPercent}%` : "—")}
                  </span>
                </div>
                <QuotaBar pct={w.usedPercent} />
                {(w.resetsAt || w.detail) && (
                  <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
                    {w.detail ?? `Reset ${formatResets(w.resetsAt)}`}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function SettingsPage() {
  const {
    keys,
    loading,
    saving,
    testing,
    testResult,
    error,
    saveKey,
    deleteKey,
    testConnection,
    clearTestResult,
    clearError,
  } = useSettings();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AddKeyFormState>(INITIAL_FORM);
  const [deletingProvider, setDeletingProvider] = useState<string | null>(null);

  const selectedProvider = PROVIDERS.find((p) => p.id === form.provider);
  const isAnthropic = form.provider === "anthropic";

  const handleSave = useCallback(async () => {
    const success = await saveKey({
      provider: form.provider,
      apiKey: form.apiKey,
      label: form.label || undefined,
      baseUrl: form.baseUrl || undefined,
      credentialType: isAnthropic ? form.credentialType : "api_key",
    });
    if (success) {
      setForm(INITIAL_FORM);
      setShowForm(false);
      clearTestResult();
    }
  }, [form, isAnthropic, saveKey, clearTestResult]);

  const handleTest = useCallback(async () => {
    await testConnection({
      provider: form.provider,
      apiKey: form.apiKey,
      baseUrl: form.baseUrl || undefined,
      credentialType: isAnthropic ? form.credentialType : "api_key",
    });
  }, [form, isAnthropic, testConnection]);

  const handleDelete = useCallback(
    async (provider: string) => {
      setDeletingProvider(provider);
      await deleteKey(provider);
      setDeletingProvider(null);
    },
    [deleteKey],
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
            Paramètres
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Gérez vos clés API et la configuration des providers LLM
          </p>
        </div>
      </div>

      <PreferredLlmCard keys={keys} />

      <AnthropicQuotaCard />

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Clés API
          </h2>
          {!showForm && (
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--color-border-focus)] text-white text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <svg
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                className="w-4 h-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4.5v15m7.5-7.5h-15"
                />
              </svg>
              Ajouter une clé
            </button>
          )}
        </div>

        {showForm && (
          <div className="mb-6 p-6 rounded-xl bg-[var(--color-bg-primary)] border border-[var(--color-border)]">
            <h3 className="font-medium text-[var(--color-text-primary)] mb-4">
              Nouvelle clé API
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">
                  Provider
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PROVIDERS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setForm((f) => ({ ...f, provider: p.id, baseUrl: "" }));
                        clearTestResult();
                      }}
                      className={`flex flex-col items-center gap-2 p-3 rounded-lg border transition-colors ${
                        form.provider === p.id
                          ? "border-[var(--color-border-focus)] bg-[var(--color-border-focus)]/5"
                          : "border-[var(--color-border)] hover:border-[var(--color-text-secondary)]"
                      }`}
                    >
                      <ProviderIcon provider={p.id} />
                      <span className="text-xs font-medium text-[var(--color-text-primary)]">
                        {p.name}
                      </span>
                    </button>
                  ))}
                </div>
                {selectedProvider && (
                  <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                    {selectedProvider.description}
                  </p>
                )}
              </div>

              {isAnthropic && (
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">
                    Type de credential
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setForm((f) => ({ ...f, credentialType: "api_key" }));
                        clearTestResult();
                      }}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        form.credentialType === "api_key"
                          ? "border-[var(--color-border-focus)] bg-[var(--color-border-focus)]/5"
                          : "border-[var(--color-border)] hover:border-[var(--color-text-secondary)]"
                      }`}
                    >
                      <div className="font-medium text-sm text-[var(--color-text-primary)]">
                        Clé API
                      </div>
                      <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                        sk-ant-api03-…
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForm((f) => ({ ...f, credentialType: "oauth" }));
                        clearTestResult();
                      }}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        form.credentialType === "oauth"
                          ? "border-[var(--color-border-focus)] bg-[var(--color-border-focus)]/5"
                          : "border-[var(--color-border)] hover:border-[var(--color-text-secondary)]"
                      }`}
                    >
                      <div className="font-medium text-sm text-[var(--color-text-primary)]">
                        Token OAuth
                      </div>
                      <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                        sk-ant-oat01-…
                      </div>
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
                    Les tokens OAuth utilisent <code>Authorization: Bearer</code> et
                    le beta <code>oauth-2025-04-20</code>. Ils peuvent coexister avec
                    une clé API dans la même organisation.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                  Label (optionnel)
                </label>
                <input
                  type="text"
                  value={form.label}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, label: e.target.value }))
                  }
                  placeholder="ex: Production, Développement..."
                  className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] text-sm focus:outline-none focus:border-[var(--color-border-focus)] transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                  {isAnthropic && form.credentialType === "oauth" ? "Token OAuth" : "Clé API"}
                </label>
                <input
                  type="password"
                  value={form.apiKey}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, apiKey: e.target.value }));
                    clearTestResult();
                    clearError();
                  }}
                  placeholder={
                    isAnthropic && form.credentialType === "oauth"
                      ? "sk-ant-oat01-..."
                      : selectedProvider?.placeholder ?? ""
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] text-sm font-mono focus:outline-none focus:border-[var(--color-border-focus)] transition-colors"
                />
              </div>

              {(selectedProvider as { hasBaseUrl?: boolean } | undefined)?.hasBaseUrl && (
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
                    Base URL
                  </label>
                  <input
                    type="url"
                    value={form.baseUrl}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, baseUrl: e.target.value }))
                    }
                    placeholder="https://your-provider.com/v1"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] text-sm focus:outline-none focus:border-[var(--color-border-focus)] transition-colors"
                  />
                </div>
              )}

              {testResult && (
                <div
                  className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
                    testResult.success
                      ? "bg-emerald-500/10 text-emerald-500"
                      : "bg-[var(--color-danger-bg)] text-[var(--color-danger)]"
                  }`}
                >
                  <svg
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    className="w-4 h-4 shrink-0"
                  >
                    {testResult.success ? (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    ) : (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                      />
                    )}
                  </svg>
                  {testResult.message}
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg text-sm bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                  <svg
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    className="w-4 h-4 shrink-0"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                    />
                  </svg>
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  onClick={handleTest}
                  disabled={!form.apiKey || testing}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] text-sm hover:bg-[var(--color-bg-tertiary)] transition-colors disabled:opacity-50"
                >
                  {testing ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <svg
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      className="w-4 h-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5.636 5.636a9 9 0 1012.728 0M12 3v9"
                      />
                    </svg>
                  )}
                  Tester la connexion
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setShowForm(false);
                      setForm(INITIAL_FORM);
                      clearTestResult();
                      clearError();
                    }}
                    className="px-4 py-2 rounded-lg text-[var(--color-text-secondary)] text-sm hover:bg-[var(--color-bg-tertiary)] transition-colors"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={!form.apiKey || saving}
                    className="px-4 py-2 rounded-lg bg-[var(--color-border-focus)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {saving ? "Enregistrement..." : "Enregistrer"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-[var(--color-bg-primary)] border border-[var(--color-border)] animate-pulse"
              />
            ))}
          </div>
        ) : keys.length === 0 ? (
          <div className="text-center py-12 rounded-xl bg-[var(--color-bg-primary)] border border-[var(--color-border)]">
            <svg
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1}
              className="w-12 h-12 mx-auto text-[var(--color-text-secondary)] opacity-50"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"
              />
            </svg>
            <p className="mt-3 text-[var(--color-text-secondary)]">
              Aucune clé API configurée
            </p>
            <p className="text-sm text-[var(--color-text-secondary)] opacity-75 mt-1">
              Ajoutez vos clés API pour connecter les providers LLM
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {keys.map((entry) => (
              <KeyCard
                key={entry.id}
                entry={entry}
                onDelete={handleDelete}
                deleting={deletingProvider === entry.provider}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
