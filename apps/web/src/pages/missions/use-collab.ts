import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import * as Y from "yjs";
import type { CollabPresence, CollabChatMessage, CollabChangeEntry, CursorPosition, ActivityState } from "@orchestrix/shared";

const PRESENCE_COLORS = [
  "#6366f1", "#ec4899", "#f59e0b", "#10b981", "#3b82f6",
  "#8b5cf6", "#ef4444", "#14b8a6", "#f97316", "#06b6d4",
];

function pickColor(clientId: string): string {
  let hash = 0;
  for (let i = 0; i < clientId.length; i++) {
    hash = (hash * 31 + clientId.charCodeAt(i)) | 0;
  }
  return PRESENCE_COLORS[Math.abs(hash) % PRESENCE_COLORS.length]!;
}

export interface UseCollabOptions {
  missionId: string | undefined;
  token: string | null;
  userName: string;
  userId: string;
}

export interface UseCollabReturn {
  doc: Y.Doc | null;
  connected: boolean;
  presences: CollabPresence[];
  chatMessages: CollabChatMessage[];
  changeHistory: CollabChangeEntry[];
  clientId: string;
  sendChatMessage: (body: string) => void;
  updateCursor: (cursor: CursorPosition | null) => void;
  updateActivity: (activity: ActivityState) => void;
}

export function useCollab({ missionId, token, userName, userId }: UseCollabOptions): UseCollabReturn {
  const [connected, setConnected] = useState(false);
  const [presences, setPresences] = useState<CollabPresence[]>([]);
  const [chatMessages, setChatMessages] = useState<CollabChatMessage[]>([]);
  const [changeHistory, setChangeHistory] = useState<CollabChangeEntry[]>([]);
  const docRef = useRef<Y.Doc | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const clientIdRef = useRef(`${userId}-${Date.now()}`);
  const activityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!missionId || !token) return;

    const doc = new Y.Doc();
    docRef.current = doc;

    const wsUrl = window.location.origin;
    const socket = io(`${wsUrl}/collab`, {
      path: "/ws",
      auth: { token },
      transports: ["websocket"],
    });
    socketRef.current = socket;

    const clientId = clientIdRef.current;
    const presence: CollabPresence = {
      clientId,
      name: userName,
      color: pickColor(clientId),
      kind: "human",
      userId,
    };

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("join", { missionId, presence });
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("sync-step-1", (payload: { stateVector: ArrayBuffer }) => {
      const sv = new Uint8Array(payload.stateVector);
      const update = Y.encodeStateAsUpdate(doc, sv);
      socket.emit("sync-step-2", { update: update.buffer.slice(update.byteOffset, update.byteOffset + update.byteLength) });

      const clientSv = Y.encodeStateVector(doc);
      socket.emit("sync-step-1", { stateVector: clientSv.buffer.slice(clientSv.byteOffset, clientSv.byteOffset + clientSv.byteLength) });
    });

    socket.on("sync-step-2", (payload: { update: ArrayBuffer }) => {
      Y.applyUpdate(doc, new Uint8Array(payload.update));
    });

    socket.on("update", (payload: { update: ArrayBuffer; clientId: string }) => {
      Y.applyUpdate(doc, new Uint8Array(payload.update));
    });

    socket.on("awareness", (_payload: { states: ArrayBuffer }) => {
      // Awareness handled via presence events for simplicity
    });

    socket.on("presence:snapshot", (payload: { presences: CollabPresence[] }) => {
      setPresences(payload.presences);
    });

    socket.on("presence:join", (payload: { presence: CollabPresence }) => {
      setPresences((prev) => {
        if (prev.some((p) => p.clientId === payload.presence.clientId)) return prev;
        return [...prev, payload.presence];
      });
    });

    socket.on("presence:leave", (payload: { clientId: string }) => {
      setPresences((prev) => prev.filter((p) => p.clientId !== payload.clientId));
    });

    socket.on("presence:update", (payload: { presence: CollabPresence }) => {
      setPresences((prev) =>
        prev.map((p) => (p.clientId === payload.presence.clientId ? payload.presence : p)),
      );
    });

    socket.on("history:entry", (payload: { entry: CollabChangeEntry }) => {
      setChangeHistory((prev) => [payload.entry, ...prev].slice(0, 200));
    });

    socket.on("chat:message", (payload: { message: CollabChatMessage }) => {
      setChatMessages((prev) => [...prev, payload.message]);
    });

    const onDocUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === "remote") return;
      const buf = update.buffer.slice(update.byteOffset, update.byteOffset + update.byteLength);
      socket.emit("update", { update: buf });
    };
    doc.on("update", onDocUpdate);

    return () => {
      doc.off("update", onDocUpdate);
      socket.emit("leave");
      socket.disconnect();
      doc.destroy();
      docRef.current = null;
      socketRef.current = null;
      if (activityTimerRef.current) clearTimeout(activityTimerRef.current);
      setConnected(false);
      setPresences([]);
      setChatMessages([]);
      setChangeHistory([]);
    };
  }, [missionId, token, userName, userId]);

  const sendChatMessage = useCallback((body: string) => {
    socketRef.current?.emit("chat:message", { body });
  }, []);

  const updateCursor = useCallback((cursor: CursorPosition | null) => {
    socketRef.current?.emit("cursor:update", { cursor });
  }, []);

  const updateActivity = useCallback((activity: ActivityState) => {
    socketRef.current?.emit("activity:update", { activity });
    if (activityTimerRef.current) clearTimeout(activityTimerRef.current);
    if (activity === "active") {
      activityTimerRef.current = setTimeout(() => {
        socketRef.current?.emit("activity:update", { activity: "idle" });
      }, 30000);
    }
  }, []);

  return {
    doc: docRef.current,
    connected,
    presences,
    chatMessages,
    changeHistory,
    clientId: clientIdRef.current,
    sendChatMessage,
    updateCursor,
    updateActivity,
  };
}
