export const APP_NAME = "Orchestrix" as const;

export {
  ORGANISATION_TEMPLATES,
  type OrganisationTemplate,
  type AgentNode,
} from "./templates.js";

export type {
  Agent,
  AgentStatus,
  AgentRole,
  AgentCapability,
  AgentHierarchy,
  AgentMetrics,
  AgentDetail,
  MissionHistoryEntry,
} from "./types/agent.js";

export type {
  AdapterType,
  PulseTrigger,
  MissionContext,
  KnowledgeContextChunk,
  KnowledgeContext,
  PulseContext,
  PulseResult,
  AdapterConfig,
  ClaudeAdapterConfig,
  CodexAdapterConfig,
  GeminiAdapterConfig,
  HttpAdapterConfig,
  AdapterHealthStatus,
  SimulationConfig,
  SimulationCapturedCall,
  SimulationResult,
  SimulationDiff,
} from "./types/adapter.js";

export {
  MISSION_STATUS_ORDER,
  MISSION_STATUS_LABELS,
  MISSION_PRIORITY_LABELS,
  type MissionStatus,
  type MissionPriority,
  type MissionListItem,
  type MissionListResponse,
  type MissionFilters,
  type MissionSortField,
  type DependencyType,
  type MissionDependency,
  type GanttMission,
  type GanttZoomLevel,
  type GanttGroupBy,
  type BoardSwimlane,
} from "./types/mission.js";

export type {
  CursorPosition,
  ActivityState,
  CollabPresence,
  CollabChatMessage,
  CollabChangeEntry,
  CollabServerEvent,
  CollabClientEvent,
} from "./types/collab.js";
