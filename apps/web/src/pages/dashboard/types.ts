import type { AgentRole, AgentStatus } from "@orchestrix/shared";

export interface DashboardAgent {
  id: string;
  name: string;
  title: string;
  role: AgentRole;
  status: AgentStatus;
  icon: string | null;
  budgetMonthlyCents: number;
  spentMonthlyCents: number;
  lastPulseAt: string | null;
  activeMission: string | null;
  pulseConfig: { enabled: boolean; intervalSec: number; maxConcurrentRuns: number };
}

export interface DashboardPulse {
  id: string;
  agentId: string;
  agentName: string;
  missionId: string | null;
  missionTitle: string | null;
  status: "pending" | "running" | "completed" | "failed";
  type: "heartbeat" | "task" | "review";
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  tokensIn: number;
  tokensOut: number;
  cost: number;
}

export interface DashboardCostEntry {
  date: string;
  agentId: string;
  agentName: string;
  costCents: number;
  tokensIn: number;
  tokensOut: number;
  pulseCount: number;
}

export interface HourlyActivity {
  hour: string;
  pulses: number;
  cost: number;
}
