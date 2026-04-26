import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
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

function swallow(_err: unknown): void {}

export function useNotifications(pollIntervalMs = 30_000): UseNotificationsResult {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();
  const { connected, unreadCount, requestBrowserPermission } = useSocketNotifications();

  const QUERY_KEY = ["notifications", orgId];
  const fallbackInterval = connected ? Math.max(pollIntervalMs, 300_000) : pollIntervalMs;
  const { data, isLoading: loading, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () =>
      apiFetch<{ data: NotificationItem[]; preferences?: NotificationPreference[] } | NotificationItem[]>(
        `/api/v1/organisations/${orgId}/notifications`,
      ).catch(() => ({ data: [], preferences: [] })),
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
    apiFetch(`/api/v1/organisations/${orgId}/notifications/${id}/read`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  const markUnread = useCallback((id: string) => {
    optimisticUpdate((items) => items.map((n) => (n.id === id ? { ...n, readAt: null } : n)));
    apiFetch(`/api/v1/organisations/${orgId}/notifications/${id}/unread`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  const markAllRead = useCallback(() => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((items) => items.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })));
    apiFetch(`/api/v1/organisations/${orgId}/notifications/read-all`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  const archive = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((items) => items.map((n) => (n.id === id ? { ...n, archivedAt: nowIso } : n)));
    apiFetch(`/api/v1/organisations/${orgId}/notifications/${id}/archive`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate, orgId]);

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
      const current = preferences.find((p) => p.channel === channel && p.eventType === eventType);
      const nextEnabled = !(current?.enabled ?? false);

      queryClient.setQueryData(QUERY_KEY, (old: typeof data) => {
        if (!old || Array.isArray(old)) return old;
        const prev = old.preferences ?? [];
        const exists = prev.some((p) => p.channel === channel && p.eventType === eventType);
        const nextPrefs = exists
          ? prev.map((p) =>
              p.channel === channel && p.eventType === eventType ? { ...p, enabled: nextEnabled } : p,
            )
          : [...prev, { channel, eventType, enabled: nextEnabled }];
        return { ...old, preferences: nextPrefs };
      });

      apiFetch(`/api/v1/organisations/${orgId}/notifications/preferences`, {
        method: "PUT",
        body: JSON.stringify({ channel, eventType, enabled: nextEnabled }),
      }).catch(swallow);
    },
    [queryClient, orgId, preferences],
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
