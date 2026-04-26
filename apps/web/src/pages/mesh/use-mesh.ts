import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import type {
  MeshConversation,
  MeshParticipant,
  MeshMessagePayload,
  MeshSendPayload,
} from "@orchestrix/shared";

interface ConversationWithParticipants extends MeshConversation {
  participants: MeshParticipant[];
}

interface ListResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export function useConversations() {
  const orgId = useCurrentOrgId();

  return useQuery({
    queryKey: ["mesh-conversations", orgId],
    queryFn: () =>
      apiFetch<ListResponse<MeshConversation>>(
        `/api/v1/organisations/${orgId}/mesh/conversations`,
      ),
    enabled: !!orgId,
  });
}

export function useConversation(id: string | undefined) {
  const orgId = useCurrentOrgId();

  return useQuery({
    queryKey: ["mesh-conversation", id],
    queryFn: () =>
      apiFetch<ConversationWithParticipants>(
        `/api/v1/organisations/${orgId}/mesh/conversations/${id}`,
      ),
    enabled: !!orgId && !!id,
  });
}

export function useMessages(conversationId: string | undefined) {
  const orgId = useCurrentOrgId();

  return useQuery({
    queryKey: ["mesh-messages", conversationId],
    queryFn: () =>
      apiFetch<ListResponse<MeshMessagePayload>>(
        `/api/v1/organisations/${orgId}/mesh/conversations/${conversationId}/messages`,
      ),
    enabled: !!orgId && !!conversationId,
    refetchInterval: 5000,
  });
}

export function useCreateConversation() {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      title: string;
      missionId?: string;
      participants: Array<{ agentId?: string; userId?: string; role?: string }>;
    }) =>
      apiFetch<ConversationWithParticipants>(
        `/api/v1/organisations/${orgId}/mesh/conversations`,
        { method: "POST", body: JSON.stringify(data) },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mesh-conversations"] });
    },
  });
}

export function useSendMessage(conversationId: string | undefined) {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: MeshSendPayload) =>
      apiFetch<MeshMessagePayload>(
        `/api/v1/organisations/${orgId}/mesh/conversations/${conversationId}/messages`,
        { method: "POST", body: JSON.stringify(data) },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["mesh-messages", conversationId],
      });
    },
  });
}

export function useUpdateConversation(conversationId: string | undefined) {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { title?: string; status?: string }) =>
      apiFetch<MeshConversation>(
        `/api/v1/organisations/${orgId}/mesh/conversations/${conversationId}`,
        { method: "PATCH", body: JSON.stringify(data) },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mesh-conversations"] });
      queryClient.invalidateQueries({
        queryKey: ["mesh-conversation", conversationId],
      });
    },
  });
}
