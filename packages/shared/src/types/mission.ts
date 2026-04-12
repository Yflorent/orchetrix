export type MissionStatus = "backlog" | "todo" | "in_progress" | "in_review" | "done" | "blocked" | "cancelled";

export type MissionPriority = "critical" | "high" | "medium" | "low";

export interface MissionListItem {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  status: MissionStatus;
  priority: MissionPriority;
  assigneeAgentId: string | null;
  assigneeAgent: { id: string; name: string; icon: string | null } | null;
  labels: { id: string; name: string; color: string }[];
  parentId: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MissionListResponse {
  data: MissionListItem[];
  pagination: {
    cursor: string | null;
    hasMore: boolean;
    total: number;
  };
}

export interface MissionFilters {
  status?: MissionStatus[];
  priority?: MissionPriority[];
  assigneeAgentId?: string;
  labels?: string[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface MissionSortField {
  field: "identifier" | "title" | "status" | "priority" | "assigneeAgent" | "createdAt" | "dueDate";
  direction: "asc" | "desc";
}

export type DependencyType = "finish_to_start" | "start_to_start" | "finish_to_finish" | "start_to_finish";

export interface MissionDependency {
  id: string;
  missionId: string;
  dependsOnId: string;
  type: DependencyType;
}

export interface GanttMission {
  id: string;
  identifier: string;
  title: string;
  status: MissionStatus;
  priority: MissionPriority;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  assigneeAgentId: string | null;
  assigneeAgent: { id: string; name: string; icon: string | null } | null;
  objectifId: string | null;
  objectifTitle: string | null;
  projectId: string | null;
  projectTitle: string | null;
  parentId: string | null;
  dependencies: MissionDependency[];
}

export type GanttZoomLevel = "day" | "week" | "month";
export type GanttGroupBy = "none" | "objectif" | "agent" | "project";

export const MISSION_STATUS_ORDER: MissionStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
  "blocked",
  "cancelled",
];

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  backlog: "Backlog",
  todo: "A faire",
  in_progress: "En cours",
  in_review: "En revue",
  done: "Termine",
  blocked: "Bloque",
  cancelled: "Annule",
};

export const MISSION_PRIORITY_LABELS: Record<MissionPriority, string> = {
  critical: "Critique",
  high: "Haute",
  medium: "Moyenne",
  low: "Basse",
};

export type BoardSwimlane = "none" | "assignee" | "priority";
