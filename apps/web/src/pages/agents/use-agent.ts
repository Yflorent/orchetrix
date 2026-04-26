import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { AgentDetail } from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";

export interface AgentCapaciteItem {
  capaciteId: string;
  config: Record<string, unknown>;
  pinVersion: boolean;
  installedAt: string;
  name: string;
  slug: string;
  description: string | null;
  type: string;
  category: string | null;
  version: string;
  icon: string | null;
}

export interface AgentKnowledgeItem {
  shareId: string;
  documentId: string;
  permission: string;
  createdAt: string;
  title: string;
  slug: string;
  sourceType: string;
  summary: string | null;
  status: string;
  chunkCount: number;
}

export function useAgent(id: string | undefined) {
  const queryClient = useQueryClient();
  const { data: agent = null, isLoading: loading, error } = useQuery({
    queryKey: ["agent", id],
    queryFn: () => apiFetch<AgentDetail>(`/api/v1/agents/${id}`),
    enabled: !!id,
  });

  const updatePulseConfig = useMutation({
    mutationFn: (patch: Partial<AgentDetail["pulseConfig"]>) =>
      apiFetch<AgentDetail>(`/api/v1/agents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ pulseConfig: patch }),
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(["agent", id], next);
    },
  });

  return {
    agent,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    updatePulseConfig,
  };
}

export function useAgentCapacites(agentId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ["agent-capacites", agentId];

  const { data: capacites = [], isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      apiFetch<{ data: AgentCapaciteItem[] }>(`/api/v1/agents/${agentId}/capacites`).then(
        (r) => r.data,
      ),
    enabled: !!agentId,
  });

  const assign = useMutation({
    mutationFn: (capaciteId: string) =>
      apiFetch(`/api/v1/agents/${agentId}/capacites`, {
        method: "POST",
        body: JSON.stringify({ capaciteId }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const remove = useMutation({
    mutationFn: (capaciteId: string) =>
      apiFetch(`/api/v1/agents/${agentId}/capacites/${capaciteId}`, {
        method: "DELETE",
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  return { capacites, isLoading, assign, remove };
}

export function useAgentKnowledge(agentId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ["agent-knowledge", agentId];

  const { data: documents = [], isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      apiFetch<{ data: AgentKnowledgeItem[] }>(`/api/v1/agents/${agentId}/knowledge`).then(
        (r) => r.data,
      ),
    enabled: !!agentId,
  });

  const share = useMutation({
    mutationFn: ({ documentId, permission = "read" }: { documentId: string; permission?: string }) =>
      apiFetch(`/api/v1/agents/${agentId}/knowledge`, {
        method: "POST",
        body: JSON.stringify({ documentId, permission }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const unshare = useMutation({
    mutationFn: (shareId: string) =>
      apiFetch(`/api/v1/agents/${agentId}/knowledge/${shareId}`, {
        method: "DELETE",
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  return { documents, isLoading, share, unshare };
}
