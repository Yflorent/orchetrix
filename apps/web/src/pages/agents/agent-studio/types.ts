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

export const MOCK_WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: "tpl-review",
    name: "Code Review Pipeline",
    description: "Revue de code multi-agents avec validation",
    icon: "code",
    nodes: [
      { id: "s1", type: "start", position: { x: 250, y: 0 }, data: { nodeType: "start", label: "Debut", config: {} } },
      { id: "a1", type: "agent", position: { x: 250, y: 120 }, data: { nodeType: "agent", label: "Analyseur", config: { agentName: "Code Analyzer", agentRole: "analyzer" } } },
      { id: "c1", type: "condition", position: { x: 250, y: 260 }, data: { nodeType: "condition", label: "Bugs trouves?", config: { condition: "bugs.length > 0" } } },
      { id: "a2", type: "agent", position: { x: 80, y: 400 }, data: { nodeType: "agent", label: "Correcteur", config: { agentName: "Bug Fixer", agentRole: "fixer" } } },
      { id: "a3", type: "agent", position: { x: 420, y: 400 }, data: { nodeType: "agent", label: "Reviewer", config: { agentName: "Reviewer", agentRole: "reviewer" } } },
      { id: "e1", type: "end", position: { x: 250, y: 540 }, data: { nodeType: "end", label: "Fin", config: {} } },
    ],
    edges: [
      { id: "e-s1-a1", source: "s1", target: "a1" },
      { id: "e-a1-c1", source: "a1", target: "c1" },
      { id: "e-c1-a2", source: "c1", target: "a2", data: { label: "Oui", conditionBranch: "true" } },
      { id: "e-c1-a3", source: "c1", target: "a3", data: { label: "Non", conditionBranch: "false" } },
      { id: "e-a2-e1", source: "a2", target: "e1" },
      { id: "e-a3-e1", source: "a3", target: "e1" },
    ],
  },
  {
    id: "tpl-data",
    name: "Data Processing",
    description: "Pipeline de traitement de donnees iteratif",
    icon: "data",
    nodes: [
      { id: "s1", type: "start", position: { x: 250, y: 0 }, data: { nodeType: "start", label: "Debut", config: {} } },
      { id: "t1", type: "transform", position: { x: 250, y: 120 }, data: { nodeType: "transform", label: "Parser", config: { transformCode: "data.map(parse)" } } },
      { id: "l1", type: "loop", position: { x: 250, y: 260 }, data: { nodeType: "loop", label: "Pour chaque item", config: { loopType: "forEach", loopCollection: "items" } } },
      { id: "a1", type: "agent", position: { x: 250, y: 400 }, data: { nodeType: "agent", label: "Processeur", config: { agentName: "Data Processor", agentRole: "processor" } } },
      { id: "e1", type: "end", position: { x: 250, y: 540 }, data: { nodeType: "end", label: "Fin", config: {} } },
    ],
    edges: [
      { id: "e-s1-t1", source: "s1", target: "t1" },
      { id: "e-t1-l1", source: "t1", target: "l1" },
      { id: "e-l1-a1", source: "l1", target: "a1" },
      { id: "e-a1-e1", source: "a1", target: "e1" },
    ],
  },
];
