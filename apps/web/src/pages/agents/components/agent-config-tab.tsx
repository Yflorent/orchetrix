import { useState, useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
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

  const [modelId, setModelId] = useState(agent.modelId ?? "");
  const [systemPrompt, setSystemPrompt] = useState(agent.systemPrompt ?? "");
  const [temperature, setTemperature] = useState(
    agent.modelParams?.temperature ?? 0.7,
  );
  const [maxTokens, setMaxTokens] = useState(
    agent.modelParams?.maxTokens ?? 4096,
  );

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

  const handleSave = useCallback(() => {
    mutation.mutate({
      modelId: modelId || null,
      systemPrompt: systemPrompt || null,
      modelParams: { temperature, maxTokens },
    });
  }, [mutation, modelId, systemPrompt, temperature, maxTokens]);

  const hasChanges =
    modelId !== (agent.modelId ?? "") ||
    systemPrompt !== (agent.systemPrompt ?? "") ||
    temperature !== (agent.modelParams?.temperature ?? 0.7) ||
    maxTokens !== (agent.modelParams?.maxTokens ?? 4096);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Modele LLM</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1.5">
              Modele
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
