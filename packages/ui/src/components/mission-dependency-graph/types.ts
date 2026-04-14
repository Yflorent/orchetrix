import type {
  MissionStatus,
  MissionPriority,
  DependencyType,
  MissionDependency,
} from "@orchestrix/shared";

export interface GraphMission {
  id: string;
  identifier: string;
  title: string;
  status: MissionStatus;
  priority: MissionPriority;
  assigneeAgent: { id: string; name: string; icon: string | null } | null;
  dependencies: MissionDependency[];
  parentId: string | null;
}

export interface MissionNodeData {
  [key: string]: unknown;
  mission: GraphMission;
  highlighted: boolean;
  selected: boolean;
  dimmed: boolean;
  onPath: boolean;
}

export interface DependencyEdgeData {
  [key: string]: unknown;
  dependencyType: DependencyType;
  highlighted: boolean;
  dimmed: boolean;
  critical: boolean;
}

export interface MissionDependencyGraphProps {
  missions: GraphMission[];
  onMissionClick?: (mission: GraphMission) => void;
  selectedMissionId?: string | null;
  onSelectionChange?: (missionId: string | null) => void;
  className?: string;
}

export const STATUS_COLORS: Record<MissionStatus, { bg: string; border: string; text: string }> = {
  backlog: { bg: "#f3f4f6", border: "#9ca3af", text: "#6b7280" },
  todo: { bg: "#eff6ff", border: "#3b82f6", text: "#1d4ed8" },
  in_progress: { bg: "#fefce8", border: "#eab308", text: "#a16207" },
  in_review: { bg: "#f0fdf4", border: "#22c55e", text: "#15803d" },
  done: { bg: "#ecfdf5", border: "#10b981", text: "#047857" },
  blocked: { bg: "#fef2f2", border: "#ef4444", text: "#b91c1c" },
  cancelled: { bg: "#f9fafb", border: "#d1d5db", text: "#9ca3af" },
};

export const PRIORITY_INDICATORS: Record<MissionPriority, { icon: string; color: string }> = {
  critical: { icon: "!!!", color: "#dc2626" },
  high: { icon: "!!", color: "#f97316" },
  medium: { icon: "!", color: "#eab308" },
  low: { icon: "-", color: "#6b7280" },
};

export const STATUS_LABELS: Record<MissionStatus, string> = {
  backlog: "Backlog",
  todo: "A faire",
  in_progress: "En cours",
  in_review: "En revue",
  done: "Termine",
  blocked: "Bloque",
  cancelled: "Annule",
};

export const DEPENDENCY_TYPE_LABELS: Record<DependencyType, string> = {
  finish_to_start: "FS",
  start_to_start: "SS",
  finish_to_finish: "FF",
  start_to_finish: "SF",
};
