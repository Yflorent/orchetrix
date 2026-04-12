import type { GanttMission, GanttZoomLevel, GanttGroupBy } from "@orchestrix/shared";

export const ROW_HEIGHT = 40;
export const ROW_GAP = 4;
export const HEADER_HEIGHT = 48;
export const SIDEBAR_WIDTH = 260;
export const MIN_BAR_WIDTH = 8;

export const STATUS_COLORS: Record<string, string> = {
  backlog: "#9ca3af",
  todo: "#60a5fa",
  in_progress: "#f59e0b",
  in_review: "#a78bfa",
  done: "#34d399",
  blocked: "#ef4444",
  cancelled: "#6b7280",
};

export const PRIORITY_BORDER: Record<string, string> = {
  critical: "#dc2626",
  high: "#f97316",
  medium: "#eab308",
  low: "#6b7280",
};

export interface TimeRange {
  start: Date;
  end: Date;
}

export function getTimeRange(missions: GanttMission[], padding = 7): TimeRange {
  const now = new Date();
  let min = new Date(now);
  let max = new Date(now);

  for (const m of missions) {
    const s = m.startDate ? new Date(m.startDate) : null;
    const e = m.dueDate ? new Date(m.dueDate) : null;
    if (s && s < min) min = new Date(s);
    if (e && e > max) max = new Date(e);
    if (s && s > max) max = new Date(s);
    if (e && e < min) min = new Date(e);
  }

  min.setDate(min.getDate() - padding);
  max.setDate(max.getDate() + padding);
  return { start: min, end: max };
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function getPixelsPerDay(zoom: GanttZoomLevel): number {
  switch (zoom) {
    case "day": return 48;
    case "week": return 16;
    case "month": return 4;
  }
}

export function dateToX(date: Date, rangeStart: Date, zoom: GanttZoomLevel): number {
  return daysBetween(rangeStart, date) * getPixelsPerDay(zoom);
}

export function xToDate(x: number, rangeStart: Date, zoom: GanttZoomLevel): Date {
  const days = x / getPixelsPerDay(zoom);
  const d = new Date(rangeStart);
  d.setDate(d.getDate() + Math.round(days));
  return d;
}

export function getTimelineWidth(range: TimeRange, zoom: GanttZoomLevel): number {
  return daysBetween(range.start, range.end) * getPixelsPerDay(zoom);
}

export interface HeaderTick {
  label: string;
  x: number;
  width: number;
  isMajor: boolean;
}

export function getHeaderTicks(range: TimeRange, zoom: GanttZoomLevel): HeaderTick[] {
  const ticks: HeaderTick[] = [];
  const ppd = getPixelsPerDay(zoom);
  const current = new Date(range.start);

  if (zoom === "day") {
    while (current <= range.end) {
      const x = dateToX(current, range.start, zoom);
      const isMajor = current.getDay() === 1;
      ticks.push({
        label: current.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
        x,
        width: ppd,
        isMajor,
      });
      current.setDate(current.getDate() + 1);
    }
  } else if (zoom === "week") {
    const d = new Date(current);
    d.setDate(d.getDate() - d.getDay() + 1);
    while (d <= range.end) {
      const x = dateToX(d, range.start, zoom);
      const isMajor = d.getDate() <= 7;
      ticks.push({
        label: d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
        x,
        width: ppd * 7,
        isMajor,
      });
      d.setDate(d.getDate() + 7);
    }
  } else {
    const d = new Date(current.getFullYear(), current.getMonth(), 1);
    while (d <= range.end) {
      const x = dateToX(d, range.start, zoom);
      const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const width = daysBetween(d, nextMonth) * ppd;
      ticks.push({
        label: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
        x,
        width,
        isMajor: d.getMonth() === 0,
      });
      d.setMonth(d.getMonth() + 1);
    }
  }
  return ticks;
}

export interface GanttGroup {
  key: string;
  label: string;
  missions: GanttMission[];
}

export function groupMissions(missions: GanttMission[], groupBy: GanttGroupBy): GanttGroup[] {
  if (groupBy === "none") {
    return [{ key: "all", label: "Toutes les missions", missions }];
  }

  const groups = new Map<string, GanttGroup>();

  for (const m of missions) {
    let key: string;
    let label: string;

    switch (groupBy) {
      case "objectif":
        key = m.objectifId ?? "none";
        label = m.objectifTitle ?? "Sans objectif";
        break;
      case "agent":
        key = m.assigneeAgentId ?? "none";
        label = m.assigneeAgent?.name ?? "Non assigne";
        break;
      case "project":
        key = m.projectId ?? "none";
        label = m.projectTitle ?? "Sans projet";
        break;
    }

    if (!groups.has(key)) {
      groups.set(key, { key, label, missions: [] });
    }
    groups.get(key)!.missions.push(m);
  }

  return Array.from(groups.values());
}

export interface CriticalPathResult {
  criticalIds: Set<string>;
  criticalEdges: Set<string>;
}

export function computeCriticalPath(missions: GanttMission[]): CriticalPathResult {
  const missionMap = new Map(missions.map(m => [m.id, m]));
  const adjList = new Map<string, string[]>();
  const reverseAdj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const m of missions) {
    adjList.set(m.id, []);
    reverseAdj.set(m.id, []);
    inDegree.set(m.id, 0);
  }

  for (const m of missions) {
    for (const dep of m.dependencies) {
      if (dep.type === "finish_to_start" && missionMap.has(dep.dependsOnId)) {
        adjList.get(dep.dependsOnId)!.push(m.id);
        reverseAdj.get(m.id)!.push(dep.dependsOnId);
        inDegree.set(m.id, (inDegree.get(m.id) ?? 0) + 1);
      }
    }
  }

  function getDuration(m: GanttMission): number {
    if (m.startDate && m.dueDate) {
      return Math.max(1, daysBetween(new Date(m.startDate), new Date(m.dueDate)));
    }
    return 1;
  }

  // Forward pass - earliest start/finish
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  const queue: string[] = [];

  for (const [id, deg] of inDegree) {
    if (deg === 0) {
      queue.push(id);
      es.set(id, 0);
    }
  }

  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topoOrder.push(id);
    const m = missionMap.get(id)!;
    const earlyFinish = (es.get(id) ?? 0) + getDuration(m);
    ef.set(id, earlyFinish);

    for (const next of adjList.get(id) ?? []) {
      const newEs = Math.max(es.get(next) ?? 0, earlyFinish);
      es.set(next, newEs);
      inDegree.set(next, (inDegree.get(next) ?? 1) - 1);
      if (inDegree.get(next) === 0) queue.push(next);
    }
  }

  // Backward pass - latest start/finish
  const projectEnd = Math.max(...Array.from(ef.values()), 0);
  const lf = new Map<string, number>();
  const ls = new Map<string, number>();

  for (const id of topoOrder.reverse()) {
    const m = missionMap.get(id)!;
    const successors = adjList.get(id) ?? [];
    const latestFinish = successors.length > 0
      ? Math.min(...successors.map(s => ls.get(s) ?? projectEnd))
      : projectEnd;
    lf.set(id, latestFinish);
    ls.set(id, latestFinish - getDuration(m));
  }

  const criticalIds = new Set<string>();
  const criticalEdges = new Set<string>();

  for (const id of missionMap.keys()) {
    const slack = (ls.get(id) ?? 0) - (es.get(id) ?? 0);
    if (Math.abs(slack) < 0.5) {
      criticalIds.add(id);
    }
  }

  for (const m of missions) {
    for (const dep of m.dependencies) {
      if (criticalIds.has(m.id) && criticalIds.has(dep.dependsOnId)) {
        criticalEdges.add(`${dep.dependsOnId}->${m.id}`);
      }
    }
  }

  return { criticalIds, criticalEdges };
}

export function formatDate(date: Date): string {
  const iso = date.toISOString();
  return iso.slice(0, iso.indexOf("T"));
}
