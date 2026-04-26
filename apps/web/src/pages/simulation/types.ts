import type { AgentStatus, MissionStatus, MissionPriority } from "@orchestrix/shared";

export type SimulationStatus = "idle" | "running" | "paused" | "completed" | "error";
export type PlaybackMode = "play" | "pause" | "step";
export type LogLevel = "info" | "warn" | "error" | "debug" | "system";

export interface SimulationAgent {
  id: string;
  name: string;
  title: string;
  status: AgentStatus;
  currentMissionId: string | null;
}

export interface SimulationMission {
  id: string;
  identifier: string;
  title: string;
  status: MissionStatus;
  priority: MissionPriority;
  assigneeAgentId: string | null;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  type: "checkout" | "status_change" | "comment" | "delegation" | "pulse_start" | "pulse_end" | "error";
  label: string;
  detail: string;
  missionId: string | null;
  missionIdentifier: string | null;
  durationMs?: number;
}

export interface DiffEntry {
  file: string;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}

export interface DiffHunk {
  header: string;
  lines: DiffLine[];
}

export interface DiffLine {
  type: "add" | "remove" | "context";
  content: string;
  lineNumber: number;
}

export interface SimulationLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  agentId: string | null;
  agentName: string | null;
  message: string;
  missionIdentifier: string | null;
}

export interface SimulationSnapshot {
  before: { missions: SimulationMission[]; agents: SimulationAgent[] };
  after: { missions: SimulationMission[]; agents: SimulationAgent[] };
}

export interface SimulationData {
  id: string;
  name: string;
  status: SimulationStatus;
  startedAt: string;
  completedAt: string | null;
  agents: SimulationAgent[];
  missions: SimulationMission[];
  timeline: TimelineEvent[];
  logs: SimulationLogEntry[];
  diff: DiffEntry[];
  snapshot: SimulationSnapshot;
  progress: number;
  currentStep: number;
  totalSteps: number;
}
