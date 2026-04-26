import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

interface AgentOption {
  id: string;
  name: string;
  icon: string | null;
}

interface LabelOption {
  id: string;
  name: string;
  color: string;
}

export function useMissionAgents() {
  const orgId = useCurrentOrgId();
  const { data: agents = [] } = useQuery({
    queryKey: ["mission-agents", orgId],
    queryFn: () =>
      apiFetch<{ data: AgentOption[] } | AgentOption[]>(
        `/api/v1/organisations/${orgId}/agents?limit=100`,
      )
        .then((res) => (Array.isArray(res) ? res : res.data ?? []))
        .catch(() => []),
    staleTime: 60_000,
  });
  return agents;
}

export function useMissionLabels() {
  const orgId = useCurrentOrgId();
  const { data: labels = [] } = useQuery({
    queryKey: ["mission-labels", orgId],
    queryFn: () =>
      apiFetch<{ data: LabelOption[] } | LabelOption[]>(
        `/api/v1/organisations/${orgId}/labels`,
      )
        .then((res) => (Array.isArray(res) ? res : res.data ?? []))
        .catch(() => []),
    staleTime: 60_000,
  });
  return labels;
}
