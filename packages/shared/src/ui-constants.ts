import type { MissionStatus, MissionPriority } from "./types/mission.js";

export const MISSION_STATUS_COLORS: Record<MissionStatus, string> = {
  backlog: "#9ca3af",
  todo: "#a78bfa",
  in_progress: "#6366f1",
  in_review: "#06b6d4",
  done: "#22c55e",
  blocked: "#ef4444",
  cancelled: "#6b7280",
};

export const PRIORITY_COLORS: Record<MissionPriority, string> = {
  critical: "#ef4444",
  high: "#f59e0b",
  medium: "#6366f1",
  low: "#6b7280",
};

export const PRIORITY_LABELS: Record<MissionPriority, string> = {
  critical: "Critique",
  high: "Haute",
  medium: "Moyenne",
  low: "Basse",
};

export const ROLE_COLORS: Record<string, string> = {
  ceo: "#ef4444",
  cto: "#f59e0b",
  vp: "#ec4899",
  lead: "#06b6d4",
  manager: "#8b5cf6",
  developer: "#22c55e",
  designer: "#f472b6",
  qa: "#14b8a6",
};

export const ROLE_LABELS: Record<string, string> = {
  ceo: "CEO",
  cto: "CTO",
  vp: "VP",
  lead: "Lead",
  manager: "Manager",
  developer: "Dev",
  designer: "Design",
  qa: "QA",
};

export const AGENT_STATUS_COLORS: Record<string, string> = {
  running: "#22c55e",
  idle: "#6b7280",
  paused: "#f59e0b",
  error: "#ef4444",
};
