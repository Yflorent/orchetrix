import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { MissionStatus, MissionPriority } from "@orchestrix/shared";
import { apiFetch } from "../../lib/api.js";
import { useRealtimeEvent } from "../../lib/realtime.js";

interface MissionUpdatePayload {
  missionId: string;
  organisationId: string;
  status?: string;
  assigneeAgentId?: string | null;
}

interface PulseUpdatePayload {
  pulseId: string;
  agentId: string;
  organisationId: string;
  missionId: string | null;
  status: string;
  finishedAt: string | null;
}

export interface CommentReactionSummary {
  count: number;
  reacted: boolean;
  users: { id: string; name: string }[];
}

export interface CommentMention {
  userId: string | null;
  agentId: string | null;
  name: string;
}

export interface MissionComment {
  id: string;
  missionId: string;
  body: string;
  parentId: string | null;
  authorUserId: string | null;
  authorAgentId: string | null;
  authorName: string;
  editedAt: string | null;
  editCount: number;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reactions: Record<string, CommentReactionSummary>;
  mentions: CommentMention[];
}

export interface MissionAttachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: string;
}

export interface Mentionable {
  kind: "user" | "agent";
  id: string;
  name: string;
  handle: string;
  icon?: string | null;
  title?: string | null;
}

export interface MissionDetail {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  status: MissionStatus;
  priority: MissionPriority;
  organisationId: string;
  assigneeAgentId: string | null;
  assigneeAgent: { id: string; name: string; icon: string | null } | null;
  labels: { id: string; name: string; color: string }[];
  parentId: string | null;
  objectifId: string | null;
  projectId: string | null;
  dueDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdByAgentId: string | null;
  createdByUserId: string | null;
  isLocked: boolean;
  lockedByAgent: { id: string; name: string } | null;
  dependenciesCount: number;
  commentsCount: number;
}

interface UseMissionResult {
  mission: MissionDetail | null;
  comments: MissionComment[];
  loading: boolean;
  error: string | null;
  updateMission: (updates: Partial<MissionDetail>) => Promise<void>;
  addComment: (body: string, parentId?: string) => Promise<void>;
  editComment: (commentId: string, body: string) => Promise<void>;
  deleteComment: (commentId: string) => Promise<void>;
  toggleReaction: (commentId: string, emoji: string, currentlyReacted: boolean) => Promise<void>;
  searchMentionables: (q: string) => Promise<Mentionable[]>;
  refreshComments: () => void;
}

export function useMission(id: string | undefined): UseMissionResult {
  const [mission, setMission] = useState<MissionDetail | null>(null);
  const [comments, setComments] = useState<MissionComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError("Identifiant mission manquant");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    apiFetch<MissionDetail>(`/api/v1/missions/${id}`)
      .then((data) => {
        if (!cancelled) {
          setMission(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erreur inconnue");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const fetchComments = useCallback(() => {
    if (!id) return;
    apiFetch<{ data: MissionComment[] }>(`/api/v1/missions/${id}/comments?limit=100`)
      .then((data) => setComments(data.data))
      .catch(() => setComments([]));
  }, [id]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  const updateMission = useCallback(
    async (updates: Partial<MissionDetail>) => {
      if (!id || !mission) return;
      const updated = await apiFetch<MissionDetail>(`/api/v1/missions/${id}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
      setMission((prev) => (prev ? { ...prev, ...updated } : prev));
    },
    [id, mission],
  );

  const addComment = useCallback(
    async (body: string, parentId?: string) => {
      if (!id) return;
      await apiFetch(`/api/v1/missions/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body, parentId }),
      });
      fetchComments();
    },
    [id, fetchComments],
  );

  const editComment = useCallback(
    async (commentId: string, body: string) => {
      if (!id) return;
      await apiFetch(`/api/v1/missions/${id}/comments/${commentId}`, {
        method: "PATCH",
        body: JSON.stringify({ body }),
      });
      fetchComments();
    },
    [id, fetchComments],
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!id) return;
      await apiFetch(`/api/v1/missions/${id}/comments/${commentId}`, {
        method: "DELETE",
      });
      fetchComments();
    },
    [id, fetchComments],
  );

  const toggleReaction = useCallback(
    async (commentId: string, emoji: string, currentlyReacted: boolean) => {
      if (!id) return;
      const method = currentlyReacted ? "DELETE" : "POST";
      await apiFetch(`/api/v1/missions/${id}/comments/${commentId}/reactions`, {
        method,
        body: JSON.stringify({ emoji }),
      });
      fetchComments();
    },
    [id, fetchComments],
  );

  const searchMentionables = useCallback(
    async (q: string): Promise<Mentionable[]> => {
      if (!mission?.organisationId) return [];
      try {
        const json = await apiFetch<{ data: Mentionable[] }>(
          `/api/v1/organisations/${mission.organisationId}/mentionables?q=${encodeURIComponent(q)}&limit=8`,
        );
        return json.data;
      } catch {
        return [];
      }
    },
    [mission?.organisationId],
  );

  const socketRef = useRef<Socket | null>(null);
  const fetchCommentsRef = useRef(fetchComments);
  fetchCommentsRef.current = fetchComments;

  useEffect(() => {
    if (!id) return;

    const token = typeof window !== "undefined" ? localStorage.getItem("orchestrix_token") : null;
    if (!token) return;

    const wsUrl = window.location.origin;
    const socket = io(wsUrl, {
      path: "/ws",
      auth: { token },
      transports: ["websocket"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("mission:join", id);
    });

    const refresh = () => fetchCommentsRef.current();
    socket.on("comment:new", refresh);
    socket.on("comment:update", refresh);
    socket.on("comment:delete", refresh);
    socket.on("comment:reaction", refresh);

    return () => {
      socket.emit("mission:leave", id);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [id]);

  // Listen on the shared app socket for mission/pulse updates, refetch the
  // mission detail when this specific mission or one of its pulses changes.
  const refetchMission = useCallback(() => {
    if (!id) return;
    apiFetch<MissionDetail>(`/api/v1/missions/${id}`)
      .then((data) => setMission(data))
      .catch(() => {});
  }, [id]);

  useRealtimeEvent<MissionUpdatePayload>("mission:updated", (payload) => {
    if (!id || payload.missionId !== id) return;
    refetchMission();
    // Pulses post their report as a mission comment on success, and the
    // insert path bypasses the emitCommentNew socket event — pulling comments
    // again here is the cheapest way to keep the thread in sync.
    fetchCommentsRef.current();
  });

  useRealtimeEvent<PulseUpdatePayload>("pulse:updated", (payload) => {
    if (!id || payload.missionId !== id) return;
    refetchMission();
    if (payload.status === "completed") {
      fetchCommentsRef.current();
    }
  });

  return {
    mission,
    comments,
    loading,
    error,
    updateMission,
    addComment,
    editComment,
    deleteComment,
    toggleReaction,
    searchMentionables,
    refreshComments: fetchComments,
  };
}
