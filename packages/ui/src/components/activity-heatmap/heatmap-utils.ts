import type { TimeRange, HeatmapCell } from "./heatmap-types.js";

export function getDateRange(timeRange: TimeRange): string[] {
  const today = new Date();
  const dates: string[] = [];
  let days: number;

  switch (timeRange) {
    case "week":
      days = 7;
      break;
    case "month":
      days = 30;
      break;
    case "quarter":
      days = 90;
      break;
  }

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().split("T")[0]!);
  }
  return dates;
}

export function buildCellMap(
  cells: HeatmapCell[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const cell of cells) {
    map.set(`${cell.agentId}:${cell.date}`, cell.count);
  }
  return map;
}

export function buildCostMap(
  cells: HeatmapCell[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const cell of cells) {
    if (cell.cost != null) {
      map.set(`${cell.agentId}:${cell.date}`, cell.cost);
    }
  }
  return map;
}

export function getMaxCount(cells: HeatmapCell[]): number {
  if (cells.length === 0) return 0;
  return Math.max(...cells.map((c) => c.count));
}

export function getColorLevel(count: number, max: number): number {
  if (count === 0 || max === 0) return -1;
  const ratio = count / max;
  if (ratio <= 0.25) return 0;
  if (ratio <= 0.5) return 1;
  if (ratio <= 0.75) return 2;
  if (ratio < 1) return 3;
  return 4;
}

export function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function getWeekLabels(dates: string[]): { label: string; index: number }[] {
  const labels: { label: string; index: number }[] = [];
  let lastWeek = -1;

  for (let i = 0; i < dates.length; i++) {
    const dateStr = dates[i]!;
    const d = new Date(dateStr + "T00:00:00");
    const week = getWeekNumber(d);
    if (week !== lastWeek) {
      labels.push({ label: formatDateShort(dateStr), index: i });
      lastWeek = week;
    }
  }
  return labels;
}

function getWeekNumber(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 1);
  const diff = d.getTime() - start.getTime();
  return Math.floor(diff / (7 * 24 * 60 * 60 * 1000));
}
