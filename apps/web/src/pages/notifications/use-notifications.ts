import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useSocketNotifications } from "./use-socket-notifications.js";
import type {
  NotificationItem,
  NotificationPreference,
  NotificationChannel,
  NotificationCategory,
} from "./types.js";

interface UseNotificationsResult {
  notifications: NotificationItem[];
  preferences: NotificationPreference[];
  loading: boolean;
  error: string | null;
  lastRefresh: Date;
  unreadCount: number;
  connected: boolean;
  refresh: () => void;
  markRead: (id: string) => void;
  markUnread: (id: string) => void;
  markAllRead: () => void;
  archive: (id: string) => void;
  reply: (id: string) => void;
  togglePreference: (channel: NotificationChannel, eventType: NotificationCategory) => void;
  requestBrowserPermission: () => Promise<NotificationPermission | "unsupported">;
}

const ORG_ID = "default";
const QUERY_KEY = ["notifications"];

function swallow(_err: unknown): void {}

export function useNotifications(pollIntervalMs = 30_000): UseNotificationsResult {
  const queryClient = useQueryClient();
  const { connected, unreadCount, requestBrowserPermission } = useSocketNotifications();

  const fallbackInterval = connected ? Math.max(pollIntervalMs, 300_000) : pollIntervalMs;
  const { data, isLoading: loading, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () =>
      apiFetch<{ data: NotificationItem[]; preferences?: NotificationPreference[] } | NotificationItem[]>(
        `/api/v1/organisations/${ORG_ID}/notifications`,
      ),
    refetchInterval: fallbackInterval,
  });

  const notifications: NotificationItem[] = Array.isArray(data) ? data : data?.data ?? [];
  const preferences: NotificationPreference[] = Array.isArray(data) ? [] : data?.preferences ?? [];

  const optimisticUpdate = useCallback(
    (updater: (prev: NotificationItem[]) => NotificationItem[]) => {
      queryClient.setQueryData(QUERY_KEY, (old: typeof data) => {
        if (!old) return old;
        if (Array.isArray(old)) return updater(old);
        return { ...old, data: updater(old.data ?? []) };
      });
    },
    [queryClient],
  );

  const markRead = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((items) => items.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n)));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/${id}/read`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate]);

  const markUnread = useCallback((id: string) => {
    optimisticUpdate((items) => items.map((n) => (n.id === id ? { ...n, readAt: null } : n)));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/${id}/unread`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate]);

  const markAllRead = useCallback(() => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((items) => items.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/read-all`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate]);

  const archive = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((items) => items.map((n) => (n.id === id ? { ...n, archivedAt: nowIso } : n)));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/${id}/archive`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate]);

  const reply = useCallback((id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target) return;
    const d = target.data as { missionId?: string; agentId?: string };
    if (d.missionId) {
      window.location.href = `/missions/${d.missionId}`;
      return;
    }
    if (d.agentId) {
      window.location.href = `/agents/${d.agentId}`;
    }
  }, [notifications]);

  const togglePreference = useCallback(
    (channel: NotificationChannel, eventType: NotificationCategory) => {
      queryClient.setQueryData(QUERY_KEY, (old: typeof data) => {
        if (!old || Array.isArray(old)) return old;
        return {
          ...old,
          preferences: (old.preferences ?? []).map((p: NotificationPreference) =>
            p.channel === channel && p.eventType === eventType ? { ...p, enabled: !p.enabled } : p,
          ),
        };
      });
      fetch(`/api/v1/organisations/${ORG_ID}/notifications/preferences`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channel, eventType, toggle: true }),
      }).catch(swallow);
    },
    [queryClient],
  );

  const computedUnreadCount = connected
    ? unreadCount
    : notifications.filter((n) => !n.readAt).length;

  return {
    notifications,
    preferences,
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    lastRefresh: new Date(dataUpdatedAt),
    unreadCount: computedUnreadCount,
    connected,
    refresh: () => { refetch(); },
    markRead,
    markUnread,
    markAllRead,
    archive,
    reply,
    togglePreference,
    requestBrowserPermission,
  };
}
