import { useCallback, useEffect, useRef, useState } from "react";
import type { DashboardLayout, WidgetInstance, WidgetSize, WidgetType } from "./types.js";

const STORAGE_KEY = "orchestrix:dashboard-analytics-layout:v1";
const API_URL = "/api/v1/users/me/dashboard-layout";
const CURRENT_VERSION = 1;

export const DEFAULT_LAYOUT: DashboardLayout = {
  version: CURRENT_VERSION,
  widgets: [
    { id: "velocity-1", type: "velocity", size: "large" },
    { id: "throughput-1", type: "throughput", size: "medium" },
    { id: "avg-time-1", type: "avg-time", size: "small" },
    { id: "cost-1", type: "cost", size: "medium" },
  ],
  updatedAt: new Date().toISOString(),
};

function isValidLayout(value: unknown): value is DashboardLayout {
  if (!value || typeof value !== "object") return false;
  const v = value as DashboardLayout;
  if (typeof v.version !== "number") return false;
  if (!Array.isArray(v.widgets)) return false;
  return v.widgets.every(
    (w) =>
      typeof w === "object" &&
      w !== null &&
      typeof w.id === "string" &&
      typeof w.type === "string" &&
      typeof w.size === "string",
  );
}

function readFromStorage(): DashboardLayout | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidLayout(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeToStorage(layout: DashboardLayout): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore quota errors
  }
}

export interface UseLayoutResult {
  layout: DashboardLayout;
  setOrder: (orderedIds: string[]) => void;
  addWidget: (type: WidgetType) => void;
  removeWidget: (id: string) => void;
  resizeWidget: (id: string, size: WidgetSize) => void;
  reset: () => void;
  syncing: boolean;
}

export function useLayout(): UseLayoutResult {
  const [layout, setLayout] = useState<DashboardLayout>(() => readFromStorage() ?? DEFAULT_LAYOUT);
  const [syncing, setSyncing] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Try to hydrate from API on mount (non-blocking).
  useEffect(() => {
    let cancelled = false;
    fetch(API_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then((remote) => {
        if (cancelled || !remote) return;
        if (isValidLayout(remote) && remote.version === CURRENT_VERSION) {
          setLayout(remote);
          writeToStorage(remote);
        }
      })
      .catch(() => {
        // API not available — stick with localStorage value.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((next: DashboardLayout) => {
    writeToStorage(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSyncing(true);
      fetch(API_URL, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      })
        .catch(() => {
          // Silent — localStorage still holds the source of truth.
        })
        .finally(() => setSyncing(false));
    }, 600);
  }, []);

  const update = useCallback(
    (mutator: (current: DashboardLayout) => DashboardLayout) => {
      setLayout((current) => {
        const next = mutator(current);
        next.updatedAt = new Date().toISOString();
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const setOrder = useCallback(
    (orderedIds: string[]) => {
      update((current) => {
        const byId = new Map(current.widgets.map((w) => [w.id, w]));
        const reordered: WidgetInstance[] = [];
        for (const id of orderedIds) {
          const w = byId.get(id);
          if (w) reordered.push(w);
        }
        // Keep any orphaned widgets at the end (defensive).
        for (const w of current.widgets) {
          if (!orderedIds.includes(w.id)) reordered.push(w);
        }
        return { ...current, widgets: reordered };
      });
    },
    [update],
  );

  const addWidget = useCallback(
    (type: WidgetType) => {
      update((current) => ({
        ...current,
        widgets: [
          ...current.widgets,
          { id: `${type}-${Date.now()}`, type, size: "medium" },
        ],
      }));
    },
    [update],
  );

  const removeWidget = useCallback(
    (id: string) => {
      update((current) => ({
        ...current,
        widgets: current.widgets.filter((w) => w.id !== id),
      }));
    },
    [update],
  );

  const resizeWidget = useCallback(
    (id: string, size: WidgetSize) => {
      update((current) => ({
        ...current,
        widgets: current.widgets.map((w) => (w.id === id ? { ...w, size } : w)),
      }));
    },
    [update],
  );

  const reset = useCallback(() => {
    update(() => ({ ...DEFAULT_LAYOUT, updatedAt: new Date().toISOString() }));
  }, [update]);

  return { layout, setOrder, addWidget, removeWidget, resizeWidget, reset, syncing };
}
