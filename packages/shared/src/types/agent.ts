export type AgentStatus = "idle" | "running" | "paused" | "error";

export type AgentRole = "ceo" | "cto" | "vp" | "director" | "manager" | "lead" | "developer" | "designer" | "qa" | "ic";

export interface Agent {
  id: string;
  organisationId: string;
  name: string;
  title: string | null;
  role: AgentRole;
  icon: string | null;
  status: AgentStatus;
  reportsTo: string | null;
  adapterType: string;
  adapterConfig: Record<string, unknown>;
  modelId: string | null;
  systemPrompt: string | null;
  modelParams: {
    temperature: number;
    maxTokens: number;
  };
  budgetMonthlyCents: number;
  spentMonthlyCents: number;
  pulseConfig: {
    enabled: boolean;
    intervalSec: number;
    maxConcurrentRuns: number;
    /** When true, a pulse is auto-triggered whenever a mission is assigned
     * to this agent (via create or update). Defaults to false to avoid
     * surprise API costs. */
    autoTriggerOnAssign?: boolean;
  };
  capabilitiesSummary: string | null;
  lastPulseAt: string | null;
  pauseReason: string | null;
  pausedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentCapability {
  id: string;
  name: string;
  level: number;
}

export interface AgentHierarchy {
  manager: Pick<Agent, "id" | "name" | "title" | "role" | "icon" | "status"> | null;
  subordinates: Pick<Agent, "id" | "name" | "title" | "role" | "icon" | "status">[];
}

export interface AgentMetrics {
  missionsCompleted: number;
  missionsCompletedThisMonth: number;
  successRate: number;
  averageTimeHours: number;
  averageTimeDeltaHours: number;
  inProgress: number;
  inProgressHighPriority: number;
}

export interface MissionHistoryEntry {
  id: string;
  title: string;
  status: "todo" | "in_progress" | "in_review" | "done" | "blocked" | "cancelled";
  durationLabel: string;
  date: string;
}

export interface AgentDetail extends Agent {
  capabilities: AgentCapability[];
  hierarchy: AgentHierarchy;
  metrics: AgentMetrics;
  recentMissions: MissionHistoryEntry[];
}
