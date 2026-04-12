export type AgentStatus = "idle" | "running" | "paused" | "error";

export type AgentRole = "ceo" | "cto" | "manager" | "engineer" | "designer" | "analyst" | "ops";

export type ColorMode = "role" | "department";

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
  selectedAgentId?: string | null;
  onSelectionChange?: (agentId: string | null) => void;
  colorMode?: ColorMode;
  className?: string;
  compact?: boolean;
}

export interface NodeColorSet {
  bg: string;
  border: string;
  text: string;
}

export const roleColors: Record<AgentRole, NodeColorSet> = {
  ceo: { bg: "#eef2ff", border: "#6366f1", text: "#4338ca" },
  cto: { bg: "#f0fdf4", border: "#22c55e", text: "#15803d" },
  manager: { bg: "#fefce8", border: "#eab308", text: "#a16207" },
  engineer: { bg: "#eff6ff", border: "#3b82f6", text: "#1d4ed8" },
  designer: { bg: "#fdf4ff", border: "#d946ef", text: "#a21caf" },
  analyst: { bg: "#f0fdfa", border: "#14b8a6", text: "#0f766e" },
  ops: { bg: "#fff7ed", border: "#f97316", text: "#c2410c" },
};

const DEPARTMENT_PALETTE: NodeColorSet[] = [
  { bg: "#eef2ff", border: "#6366f1", text: "#4338ca" },
  { bg: "#f0fdf4", border: "#22c55e", text: "#15803d" },
  { bg: "#fefce8", border: "#eab308", text: "#a16207" },
  { bg: "#fdf4ff", border: "#d946ef", text: "#a21caf" },
  { bg: "#fff7ed", border: "#f97316", text: "#c2410c" },
  { bg: "#f0fdfa", border: "#14b8a6", text: "#0f766e" },
  { bg: "#fef2f2", border: "#ef4444", text: "#b91c1c" },
  { bg: "#eff6ff", border: "#3b82f6", text: "#1d4ed8" },
];

export function buildDepartmentColors(agents: OrgAgent[]): Map<string, NodeColorSet> {
  const departments = [...new Set(agents.map((a) => a.department).filter((d): d is string => typeof d === "string"))];
  const map = new Map<string, NodeColorSet>();
  for (let i = 0; i < departments.length; i++) {
    const dept = departments[i];
    const color = DEPARTMENT_PALETTE[i % DEPARTMENT_PALETTE.length];
    if (dept && color) map.set(dept, color);
  }
  return map;
}

export function getNodeColors(
  agent: OrgAgent,
  colorMode: ColorMode,
  departmentColors: Map<string, NodeColorSet>,
): NodeColorSet {
  if (colorMode === "department" && agent.department) {
    return departmentColors.get(agent.department) ?? roleColors[agent.role] ?? roleColors.engineer;
  }
  return roleColors[agent.role] ?? roleColors.engineer;
}

export const statusIndicator: Record<AgentStatus, { color: string; label: string }> = {
  idle: { color: "#9ca3af", label: "Idle" },
  running: { color: "#22c55e", label: "Running" },
  paused: { color: "#eab308", label: "Paused" },
  error: { color: "#ef4444", label: "Error" },
};
