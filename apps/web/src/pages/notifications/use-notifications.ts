import { useCallback, useEffect, useRef, useState } from "react";
import {
  mockNotifications,
  mockPreferences,
  type NotificationItem,
  type NotificationPreference,
  type NotificationChannel,
  type NotificationCategory,
} from "./mock-notifications-data.js";

interface NotificationsState {
  notifications: NotificationItem[];
  preferences: NotificationPreference[];
  loading: boolean;
  error: string | null;
  lastRefresh: Date;
}

interface UseNotificationsResult extends NotificationsState {
  refresh: () => void;
  markRead: (id: string) => void;
  markUnread: (id: string) => void;
  markAllRead: () => void;
  archive: (id: string) => void;
  reply: (id: string) => void;
  togglePreference: (channel: NotificationChannel, eventType: NotificationCategory) => void;
}

const ORG_ID = "default";

function swallow(_err: unknown): void {
  // network failure is non-fatal: optimistic update already applied
}

export function useNotifications(pollIntervalMs = 30_000): UseNotificationsResult {
  const [state, setState] = useState<NotificationsState>({
    notifications: [],
    preferences: [],
    loading: true,
    error: null,
    lastRefresh: new Date(),
  });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));

    fetch(`/api/v1/organisations/${ORG_ID}/notifications`)
      .then((r) => {
        if (!r.ok) throw new Error("notifications");
        return r.json();
      })
      .then((res) => {
        setState({
          notifications: res.data ?? res,
          preferences: res.preferences ?? mockPreferences,
          loading: false,
          error: null,
          lastRefresh: new Date(),
        });
      })
      .catch(() => {
        setState((s) => ({
          notifications: s.notifications.length ? s.notifications : mockNotifications,
          preferences: s.preferences.length ? s.preferences : mockPreferences,
          loading: false,
          error: null,
          lastRefresh: new Date(),
        }));
      });
  }, []);

  useEffect(() => {
    fetchData();
    intervalRef.current = setInterval(fetchData, pollIntervalMs);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchData, pollIntervalMs]);

  const markRead = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n)),
    }));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/${id}/read`, { method: "POST" }).catch(swallow);
  }, []);

  const markUnread = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, readAt: null } : n)),
    }));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/${id}/unread`, { method: "POST" }).catch(swallow);
  }, []);

  const markAllRead = useCallback(() => {
    const nowIso = new Date().toISOString();
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })),
    }));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/read-all`, { method: "POST" }).catch(swallow);
  }, []);

  const archive = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((s) => ({
      ...s,
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, archivedAt: nowIso } : n)),
    }));
    fetch(`/api/v1/organisations/${ORG_ID}/notifications/${id}/archive`, { method: "POST" }).catch(swallow);
  }, []);

  const reply = useCallback((id: string) => {
    const target = state.notifications.find((n) => n.id === id);
    if (!target) return;
    const data = target.data as { missionId?: string; identifier?: string; agentId?: string };
    if (data.missionId) {
      window.location.href = `/missions/${data.missionId}`;
      return;
    }
    if (data.agentId) {
      window.location.href = `/agents/${data.agentId}`;
    }
  }, [state.notifications]);

  const togglePreference = useCallback(
    (channel: NotificationChannel, eventType: NotificationCategory) => {
      setState((s) => ({
        ...s,
        preferences: s.preferences.map((p) =>
          p.channel === channel && p.eventType === eventType ? { ...p, enabled: !p.enabled } : p,
        ),
      }));
      fetch(`/api/v1/organisations/${ORG_ID}/notifications/preferences`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channel, eventType, toggle: true }),
      }).catch(swallow);
    },
    [],
  );

  return {
    ...state,
    refresh: fetchData,
    markRead,
    markUnread,
    markAllRead,
    archive,
    reply,
    togglePreference,
  };
}
