export type AgentStatus = "idle" | "running" | "paused" | "error";

export type AgentRole = "ceo" | "cto" | "manager" | "engineer" | "designer" | "analyst" | "ops";

export interface OrgAgent {
  id: string;
  name: string;
  title?: string;
  role: AgentRole;
  status: AgentStatus;
  icon?: string | null;
  reportsTo?: string | null;
  department?: string;
}

export interface OrgChartProps {
  agents: OrgAgent[];
  onAgentClick?: (agent: OrgAgent) => void;
  onHierarchyChange?: (agentId: string, newReportsTo: string | null) => void;
  className?: string;
  compact?: boolean;
}

export const roleColors: Record<AgentRole, { bg: string; border: string; text: string }> = {
  ceo: { bg: "#eef2ff", border: "#6366f1", text: "#4338ca" },
  cto: { bg: "#f0fdf4", border: "#22c55e", text: "#15803d" },
  manager: { bg: "#fefce8", border: "#eab308", text: "#a16207" },
  engineer: { bg: "#eff6ff", border: "#3b82f6", text: "#1d4ed8" },
  designer: { bg: "#fdf4ff", border: "#d946ef", text: "#a21caf" },
  analyst: { bg: "#f0fdfa", border: "#14b8a6", text: "#0f766e" },
  ops: { bg: "#fff7ed", border: "#f97316", text: "#c2410c" },
};

export const statusIndicator: Record<AgentStatus, { color: string; label: string }> = {
  idle: { color: "#9ca3af", label: "Idle" },
  running: { color: "#22c55e", label: "Running" },
  paused: { color: "#eab308", label: "Paused" },
  error: { color: "#ef4444", label: "Error" },
};
