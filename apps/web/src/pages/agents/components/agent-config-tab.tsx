import { useState, useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Textarea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orchestrix/ui";
import type { AgentDetail } from "@orchestrix/shared";
import { apiFetch } from "../../../lib/api.js";

const LLM_MODELS = [
  { value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
  { value: "gpt-4o", label: "GPT-4o" },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { value: "custom", label: "Custom" },
] as const;

interface AgentConfigTabProps {
  agent: AgentDetail;
}

export function AgentConfigTab({ agent }: AgentConfigTabProps) {
  const queryClient = useQueryClient();

  const [adapterType, setAdapterType] = useState(agent.adapterType ?? "mock");
  const [modelId, setModelId] = useState(agent.modelId ?? "");
  const [systemPrompt, setSystemPrompt] = useState(agent.systemPrompt ?? "");
  const [temperature, setTemperature] = useState(
    agent.modelParams?.temperature ?? 0.7,
  );
  const [maxTokens, setMaxTokens] = useState(
    agent.modelParams?.maxTokens ?? 4096,
  );
  const [autoTrigger, setAutoTrigger] = useState(
    agent.pulseConfig?.autoTriggerOnAssign ?? false,
  );
  const initialApiKey = (agent.adapterConfig as Record<string, unknown>)?.apiKey as
    | string
    | undefined;
  const [apiKey, setApiKey] = useState(initialApiKey ?? "");

  const mutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiFetch(`/api/v1/agents/${agent.id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent", agent.id] });
    },
  });

  const pulseMutation = useMutation({
    mutationFn: (patch: { autoTriggerOnAssign: boolean }) =>
      apiFetch(`/api/v1/agents/${agent.id}`, {
        method: "PATCH",
        body: JSON.stringify({ pulseConfig: patch }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent", agent.id] });
    },
  });

  const handleAutoTriggerToggle = useCallback(
    (next: boolean) => {
      setAutoTrigger(next);
      pulseMutation.mutate({ autoTriggerOnAssign: next });
    },
    [pulseMutation],
  );

  const handleSave = useCallback(() => {
    const baseConfig = (agent.adapterConfig as Record<string, unknown>) ?? {};
    const nextAdapterConfig = { ...baseConfig };
    if (apiKey) {
      nextAdapterConfig.apiKey = apiKey;
    } else {
      delete nextAdapterConfig.apiKey;
    }
    if (modelId) nextAdapterConfig.model = modelId;

    mutation.mutate({
      adapterType,
      modelId: modelId || null,
      systemPrompt: systemPrompt || null,
      modelParams: { temperature, maxTokens },
      adapterConfig: nextAdapterConfig,
    });
  }, [mutation, adapterType, modelId, systemPrompt, temperature, maxTokens, apiKey, agent.adapterConfig]);

  const hasChanges =
    adapterType !== (agent.adapterType ?? "mock") ||
    modelId !== (agent.modelId ?? "") ||
    systemPrompt !== (agent.systemPrompt ?? "") ||
    temperature !== (agent.modelParams?.temperature ?? 0.7) ||
    maxTokens !== (agent.modelParams?.maxTokens ?? 4096) ||
    apiKey !== (initialApiKey ?? "");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Provider & modèle LLM</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
              Provider
            </label>
            <Select value={adapterType} onValueChange={setAdapterType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mock">Mock (démo — aucune clé requise)</SelectItem>
                <SelectItem value="claude">Claude (Anthropic)</SelectItem>
                <SelectItem value="codex">OpenAI (GPT)</SelectItem>
                <SelectItem value="gemini">Gemini (Google)</SelectItem>
                <SelectItem value="http">HTTP générique</SelectItem>
              </SelectContent>
            </Select>
            {adapterType === "mock" && (
              <p className="text-xs text-[var(--color-text-tertiary)] mt-1.5">
                Mode démo : l&apos;agent retourne une réponse bidon. Passe à Claude
                ou OpenAI pour faire de vrais appels LLM.
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
              Modèle
            </label>
            <Select value={modelId} onValueChange={setModelId}>
              <SelectTrigger>
                <SelectValue placeholder="Selectionner un modele" />
              </SelectTrigger>
              <SelectContent>
                {LLM_MODELS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Clé API ({agent.adapterType})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={
              agent.adapterType === "claude"
                ? "sk-ant-…"
                : agent.adapterType === "codex"
                  ? "sk-…"
                  : agent.adapterType === "gemini"
                    ? "AIza…"
                    : "Clé spécifique au provider"
            }
            autoComplete="off"
          />
          <p className="text-xs text-[var(--color-text-tertiary)]">
            Optionnelle. Si vide, le serveur retombe sur les variables d&apos;environnement
            (<code>ANTHROPIC_API_KEY</code>, <code>OPENAI_API_KEY</code>,{" "}
            <code>GOOGLE_API_KEY</code>).
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>System Prompt</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            placeholder="Definir le comportement et le contexte de l'agent..."
            rows={8}
            className="font-mono text-xs"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Parametres du modele</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                Temperature
              </label>
              <span className="text-sm font-mono text-[var(--color-text-tertiary)]">
                {temperature.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.01}
              value={temperature}
              onChange={(e) => setTemperature(parseFloat(e.target.value))}
              className="w-full accent-[var(--color-border-focus)]"
            />
            <div className="flex justify-between text-xs text-[var(--color-text-tertiary)] mt-1">
              <span>Precis</span>
              <span>Creatif</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-[var(--color-text-secondary)]">
                Max Tokens
              </label>
              <span className="text-sm font-mono text-[var(--color-text-tertiary)]">
                {maxTokens.toLocaleString()}
              </span>
            </div>
            <input
              type="range"
              min={256}
              max={128000}
              step={256}
              value={maxTokens}
              onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
              className="w-full accent-[var(--color-border-focus)]"
            />
            <div className="flex justify-between text-xs text-[var(--color-text-tertiary)] mt-1">
              <span>256</span>
              <span>128K</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Automatisation des pulses</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoTrigger}
              onChange={(e) => handleAutoTriggerToggle(e.target.checked)}
              disabled={pulseMutation.isPending}
              className="mt-0.5 w-4 h-4 accent-[var(--color-border-focus)]"
            />
            <div className="flex-1">
              <div className="text-sm font-medium text-[var(--color-text-primary)]">
                Déclencher automatiquement un pulse à l&apos;assignation d&apos;une mission
              </div>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                Quand activé, cet agent lance un pulse dès qu&apos;une mission lui est
                assignée (création ou réassignation). Désactivé par défaut pour éviter
                les coûts API imprévus.
              </p>
              {pulseMutation.isError && (
                <p className="text-xs text-red-600 mt-1">
                  Erreur lors de la mise à jour.
                </p>
              )}
            </div>
          </label>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3 justify-end">
        {mutation.isSuccess && (
          <span className="text-sm text-green-600">Sauvegarde reussie</span>
        )}
        {mutation.isError && (
          <span className="text-sm text-red-600">Erreur lors de la sauvegarde</span>
        )}
        <Button
          variant="primary"
          onClick={handleSave}
          disabled={!hasChanges || mutation.isPending}
        >
          {mutation.isPending ? "Sauvegarde..." : "Sauvegarder"}
        </Button>
      </div>
    </div>
  );
}
