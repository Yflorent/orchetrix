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
