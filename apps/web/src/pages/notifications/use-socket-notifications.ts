import { useEffect, useRef, useCallback, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import type { NotificationItem } from "./types.js";

interface NotificationPayload {
  id: string;
  organisationId: string;
  recipientUserId: string | null;
  recipientAgentId: string | null;
  type: string;
  title: string;
  body: string | null;
  data: unknown;
  createdAt: string;
  readAt: string | null;
}

interface UseSocketNotificationsOptions {
  enabled?: boolean;
  onNewNotification?: (notification: NotificationPayload) => void;
}

const QUERY_KEY = ["notifications"];

export function useSocketNotifications(options: UseSocketNotificationsOptions = {}) {
  const { enabled = true, onNewNotification } = options;
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const onNewRef = useRef(onNewNotification);
  onNewRef.current = onNewNotification;

  useEffect(() => {
    if (!enabled) return;

    const token = localStorage.getItem("orchestrix_token");
    if (!token) return;

    const wsUrl = window.location.origin;
    const socket = io(wsUrl, {
      path: "/ws",
      auth: { token },
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
    });
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    socket.on("notification:new", (payload: NotificationPayload) => {
      queryClient.setQueryData(QUERY_KEY, (old: unknown) => {
        const data = (payload.data as Record<string, unknown>) ?? {};
        const rawSeverity = typeof data.severity === "string" ? data.severity : "info";
        const severity: NotificationItem["severity"] =
          rawSeverity === "warning" || rawSeverity === "critical" || rawSeverity === "success"
            ? rawSeverity
            : "info";
        const item: NotificationItem = {
          id: payload.id,
          organisationId: payload.organisationId,
          type: payload.type as NotificationItem["type"],
          severity,
          title: payload.title,
          body: payload.body,
          data,
          recipientUserId: payload.recipientUserId,
          recipientAgentId: payload.recipientAgentId,
          agentName: null,
          channelsSent: ["in_app"],
          readAt: null,
          archivedAt: null,
          createdAt: payload.createdAt,
        };

        if (!old) return { data: [item] };
        if (Array.isArray(old)) return [item, ...old];
        const prev = (old as { data?: NotificationItem[] }).data ?? [];
        return { ...old, data: [item, ...prev] };
      });

      setUnreadCount((c) => c + 1);
      socket.emit("notification:ack", payload.id);
      onNewRef.current?.(payload);

      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(payload.title, {
          body: payload.body ?? undefined,
          icon: "/favicon.ico",
          tag: payload.id,
        });
      }
    });

    socket.on("notification:read", (payload: { id: string; readAt: string }) => {
      queryClient.setQueryData(QUERY_KEY, (old: unknown) => {
        if (!old) return old;
        const update = (items: NotificationItem[]) =>
          items.map((n) => (n.id === payload.id ? { ...n, readAt: payload.readAt } : n));
        if (Array.isArray(old)) return update(old);
        return { ...old, data: update((old as { data?: NotificationItem[] }).data ?? []) };
      });
    });

    socket.on("notification:all_read", (payload: { readAt: string }) => {
      queryClient.setQueryData(QUERY_KEY, (old: unknown) => {
        if (!old) return old;
        const update = (items: NotificationItem[]) =>
          items.map((n) => ({ ...n, readAt: n.readAt ?? payload.readAt }));
        if (Array.isArray(old)) return update(old);
        return { ...old, data: update((old as { data?: NotificationItem[] }).data ?? []) };
      });
      setUnreadCount(0);
    });

    socket.on("notification:unread_count", (payload: { count: number }) => {
      setUnreadCount(payload.count);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [enabled, queryClient]);

  const requestBrowserPermission = useCallback(async () => {
    if (!("Notification" in window)) return "unsupported" as const;
    if (Notification.permission === "granted") return "granted" as const;
    if (Notification.permission === "denied") return "denied" as const;
    const result = await Notification.requestPermission();
    return result;
  }, []);

  return {
    connected,
    unreadCount,
    requestBrowserPermission,
  };
}
