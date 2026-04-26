export type WorkflowNodeType = "agent" | "condition" | "loop" | "start" | "end" | "transform";

export interface WorkflowNodeConfig {
  agentId?: string;
  agentName?: string;
  agentRole?: string;
  agentIcon?: string | null;
  condition?: string;
  conditionBranches?: { label: string; value: string }[];
  loopType?: "count" | "while" | "forEach";
  loopCount?: number;
  loopCondition?: string;
  loopCollection?: string;
  transformCode?: string;
  label?: string;
  description?: string;
  timeout?: number;
  retryCount?: number;
  retryDelay?: number;
}

export interface WorkflowNodeData {
  [key: string]: unknown;
  nodeType: WorkflowNodeType;
  label: string;
  description?: string;
  config: WorkflowNodeConfig;
  selected: boolean;
  running: boolean;
  completed: boolean;
  error: boolean;
}

export interface WorkflowEdgeData {
  [key: string]: unknown;
  label?: string;
  conditionBranch?: string;
  animated: boolean;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  nodes: Array<{ id: string; type: WorkflowNodeType; position: { x: number; y: number }; data: Omit<WorkflowNodeData, "selected" | "running" | "completed" | "error"> }>;
  edges: Array<{ id: string; source: string; target: string; data?: Partial<WorkflowEdgeData> }>;
}

export interface PaletteItem {
  type: WorkflowNodeType;
  label: string;
  description: string;
  icon: string;
  color: string;
}

export const NODE_COLORS: Record<WorkflowNodeType, { bg: string; border: string; text: string; icon: string }> = {
  start: { bg: "#ecfdf5", border: "#10b981", text: "#047857", icon: "#10b981" },
  end: { bg: "#fef2f2", border: "#ef4444", text: "#b91c1c", icon: "#ef4444" },
  agent: { bg: "#eff6ff", border: "#3b82f6", text: "#1d4ed8", icon: "#3b82f6" },
  condition: { bg: "#fefce8", border: "#eab308", text: "#a16207", icon: "#eab308" },
  loop: { bg: "#f5f3ff", border: "#8b5cf6", text: "#6d28d9", icon: "#8b5cf6" },
  transform: { bg: "#fff7ed", border: "#f97316", text: "#c2410c", icon: "#f97316" },
};

export const PALETTE_ITEMS: PaletteItem[] = [
  { type: "start", label: "Debut", description: "Point d'entree du workflow", icon: "play", color: "#10b981" },
  { type: "end", label: "Fin", description: "Point de sortie du workflow", icon: "stop", color: "#ef4444" },
  { type: "agent", label: "Agent", description: "Execute une tache par un agent", icon: "user", color: "#3b82f6" },
  { type: "condition", label: "Condition", description: "Branchement conditionnel", icon: "split", color: "#eab308" },
  { type: "loop", label: "Boucle", description: "Repete des etapes", icon: "loop", color: "#8b5cf6" },
  { type: "transform", label: "Transform", description: "Transforme les donnees", icon: "code", color: "#f97316" },
];

