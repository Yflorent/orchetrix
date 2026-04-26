import type { AgentRole, AgentStatus, MissionStatus, MissionPriority } from "@orchestrix/shared";

export interface WorkflowAgent {
  id: string;
  name: string;
  title: string;
  role: AgentRole;
  status: AgentStatus;
  icon: string | null;
  reportsTo: string | null;
  department: string;
  workload: number;
  capacity: number;
}

export interface WorkflowMission {
  id: string;
  identifier: string;
  title: string;
  status: MissionStatus;
  priority: MissionPriority;
  assigneeAgentId: string | null;
  parentId: string | null;
  objectifId: string | null;
  projectId: string | null;
  sprintId: string | null;
  createdAt: string;
  dueDate: string | null;
}

export interface WorkflowObjectif {
  id: string;
  title: string;
  projectId: string;
}

export interface WorkflowProject {
  id: string;
  name: string;
}

export interface WorkflowSprint {
  id: string;
  name: string;
  projectId: string;
}

export interface WorkflowData {
  agents: WorkflowAgent[];
  missions: WorkflowMission[];
  objectifs: WorkflowObjectif[];
  projects: WorkflowProject[];
  sprints: WorkflowSprint[];
}
