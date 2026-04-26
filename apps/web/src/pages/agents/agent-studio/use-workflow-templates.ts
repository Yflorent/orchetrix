import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../../lib/api.js";
import { useCurrentOrgId } from "../../../lib/org-context.js";
import type { WorkflowTemplate } from "./types.js";

interface WorkflowTemplateRow {
  id: string;
  organisationId: string;
  name: string;
  description: string | null;
  icon: string;
  graph: {
    nodes: WorkflowTemplate["nodes"];
    edges: WorkflowTemplate["edges"];
  };
  createdAt: string;
  updatedAt: string;
}

function rowToTemplate(row: WorkflowTemplateRow): WorkflowTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    icon: row.icon,
    nodes: row.graph.nodes,
    edges: row.graph.edges,
  };
}

export function useWorkflowTemplates() {
  const queryClient = useQueryClient();
  const orgId = useCurrentOrgId();
  const QUERY_KEY = ["workflow-templates", orgId];

  const { data: templates = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () =>
      apiFetch<{ data: WorkflowTemplateRow[] }>(
        `/api/v1/organisations/${orgId}/workflow-templates`,
      )
        .then((r) => r.data.map(rowToTemplate))
        .catch(() => []),
  });

  const create = useMutation({
    mutationFn: (tpl: Omit<WorkflowTemplate, "id">) =>
      apiFetch<WorkflowTemplateRow>(`/api/v1/organisations/${orgId}/workflow-templates`, {
        method: "POST",
        body: JSON.stringify({
          name: tpl.name,
          description: tpl.description || null,
          icon: tpl.icon,
          graph: { nodes: tpl.nodes, edges: tpl.edges },
        }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });

  const update = useMutation({
    mutationFn: ({ id, ...patch }: Partial<WorkflowTemplate> & { id: string }) =>
      apiFetch<WorkflowTemplateRow>(
        `/api/v1/organisations/${orgId}/workflow-templates/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            ...(patch.name !== undefined && { name: patch.name }),
            ...(patch.description !== undefined && { description: patch.description || null }),
            ...(patch.icon !== undefined && { icon: patch.icon }),
            ...(patch.nodes !== undefined && patch.edges !== undefined && {
              graph: { nodes: patch.nodes, edges: patch.edges },
            }),
          }),
        },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/organisations/${orgId}/workflow-templates/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });

  const runTemplate = useMutation({
    mutationFn: (templateId: string) =>
      apiFetch<WorkflowRunRow>(
        `/api/v1/organisations/${orgId}/workflow-templates/${templateId}/run`,
        { method: "POST", body: JSON.stringify({ input: {} }) },
      ),
  });

  const getRun = (runId: string): Promise<WorkflowRunRow> =>
    apiFetch<WorkflowRunRow>(
      `/api/v1/organisations/${orgId}/workflow-runs/${runId}`,
    );

  return { templates, isLoading, create, update, remove, runTemplate, getRun };
}

export interface WorkflowRunRow {
  id: string;
  organisationId: string;
  templateId: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  triggerKind: string;
  graphSnapshot: { nodes: unknown[]; edges: unknown[] };
  nodeResults: Record<
    string,
    {
      status: "pending" | "running" | "completed" | "skipped" | "failed";
      startedAt?: string;
      completedAt?: string;
      output?: unknown;
      error?: string;
    }
  >;
  currentNodeId: string | null;
  errorMessage: string | null;
  input: unknown;
  output: unknown;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}
