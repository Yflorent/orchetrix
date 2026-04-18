import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { MissionStatus, MissionPriority } from "@orchestrix/shared";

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

    fetch(`/api/v1/missions/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<MissionDetail>;
      })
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
    fetch(`/api/v1/missions/${id}/comments?limit=100`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<{ data: MissionComment[] }>;
      })
      .then((data) => setComments(data.data))
      .catch(() => setComments([]));
  }, [id]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  const updateMission = useCallback(
    async (updates: Partial<MissionDetail>) => {
      if (!id || !mission) return;
      const res = await fetch(`/api/v1/missions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const updated = (await res.json()) as MissionDetail;
      setMission((prev) => (prev ? { ...prev, ...updated } : prev));
    },
    [id, mission],
  );

  const addComment = useCallback(
    async (body: string, parentId?: string) => {
      if (!id) return;
      const res = await fetch(`/api/v1/missions/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, parentId }),
      });
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      fetchComments();
    },
    [id, fetchComments],
  );

  const editComment = useCallback(
    async (commentId: string, body: string) => {
      if (!id) return;
      const res = await fetch(`/api/v1/missions/${id}/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      fetchComments();
    },
    [id, fetchComments],
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!id) return;
      const res = await fetch(`/api/v1/missions/${id}/comments/${commentId}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 204) throw new Error(`Erreur ${res.status}`);
      fetchComments();
    },
    [id, fetchComments],
  );

  const toggleReaction = useCallback(
    async (commentId: string, emoji: string, currentlyReacted: boolean) => {
      if (!id) return;
      const method = currentlyReacted ? "DELETE" : "POST";
      const res = await fetch(`/api/v1/missions/${id}/comments/${commentId}/reactions`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      fetchComments();
    },
    [id, fetchComments],
  );

  const searchMentionables = useCallback(
    async (q: string): Promise<Mentionable[]> => {
      if (!mission?.organisationId) return [];
      const res = await fetch(
        `/api/v1/organisations/${mission.organisationId}/mentionables?q=${encodeURIComponent(q)}&limit=8`,
      );
      if (!res.ok) return [];
      const json = (await res.json()) as { data: Mentionable[] };
      return json.data;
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
