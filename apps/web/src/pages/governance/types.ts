export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired";

export type ApprovalType =
  | "hire_agent"
  | "budget_increase"
  | "mission_cancel"
  | "cross_team_delegation"
  | "config_change"
  | "secret_rotation";

export interface ApprovalItem {
  id: string;
  organisationId: string;
  type: ApprovalType;
  status: ApprovalStatus;
  requesterName: string;
  requesterKind: "agent" | "user";
  summary: string;
  justification: string | null;
  data: Record<string, unknown>;
  expiresAt: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  createdAt: string;
}

export type Permission =
  | "missions.create"
  | "missions.edit"
  | "missions.delete"
  | "missions.assign"
  | "agents.create"
  | "agents.edit"
  | "agents.fire"
  | "budgets.view"
  | "budgets.edit"
  | "secrets.view"
  | "secrets.rotate"
  | "audit.view"
  | "audit.export"
  | "approvals.decide"
  | "integrations.manage";

export interface RoleRow {
  id: string;
  name: string;
  scope: "system" | "custom";
  description: string;
  memberCount: number;
  inheritsFromId: string | null;
  permissions: Permission[];
}

export type AuditAction =
  | "mission.create"
  | "mission.update"
  | "mission.delete"
  | "agent.hire"
  | "agent.fire"
  | "budget.update"
  | "secret.rotate"
  | "secret.access"
  | "approval.approve"
  | "approval.reject"
  | "role.update"
  | "login.success"
  | "login.failed";

export interface AuditEntry {
  id: string;
  actorType: "agent" | "user" | "system";
  actorName: string;
  action: AuditAction;
  entityType: string;
  entityRef: string;
  summary: string;
  ipAddress: string | null;
  changes: Array<{ field: string; from: unknown; to: unknown }> | null;
  createdAt: string;
}

export type SecretKind = "api_key" | "oauth_token" | "webhook_secret" | "ssh_key" | "db_password";

export interface SecretItem {
  id: string;
  name: string;
  kind: SecretKind;
  masked: string;
  scope: string;
  lastRotatedAt: string | null;
  expiresAt: string | null;
  createdBy: string;
  accessCount30d: number;
}

export const ALL_PERMISSIONS: { key: Permission; group: string; label: string }[] = [
  { key: "missions.create", group: "Missions", label: "Créer" },
  { key: "missions.edit", group: "Missions", label: "Modifier" },
  { key: "missions.assign", group: "Missions", label: "Assigner" },
  { key: "missions.delete", group: "Missions", label: "Supprimer" },
  { key: "agents.create", group: "Agents", label: "Embaucher" },
  { key: "agents.edit", group: "Agents", label: "Modifier" },
  { key: "agents.fire", group: "Agents", label: "Licencier" },
  { key: "budgets.view", group: "Budgets", label: "Consulter" },
  { key: "budgets.edit", group: "Budgets", label: "Modifier" },
  { key: "secrets.view", group: "Secrets", label: "Consulter (masqué)" },
  { key: "secrets.rotate", group: "Secrets", label: "Roter" },
  { key: "audit.view", group: "Audit", label: "Consulter" },
  { key: "audit.export", group: "Audit", label: "Exporter" },
  { key: "approvals.decide", group: "Gouvernance", label: "Décider approbations" },
  { key: "integrations.manage", group: "Intégrations", label: "Gérer" },
];

export const APPROVAL_TYPE_LABELS: Record<ApprovalType, string> = {
  hire_agent: "Embauche",
  budget_increase: "Budget",
  mission_cancel: "Annulation mission",
  cross_team_delegation: "Délégation cross-team",
  config_change: "Configuration",
  secret_rotation: "Rotation secret",
};

export const ACTION_LABELS: Record<AuditAction, string> = {
  "mission.create": "Mission créée",
  "mission.update": "Mission modifiée",
  "mission.delete": "Mission supprimée",
  "agent.hire": "Embauche agent",
  "agent.fire": "Licenciement agent",
  "budget.update": "Budget modifié",
  "secret.rotate": "Secret roté",
  "secret.access": "Secret consulté",
  "approval.approve": "Approbation accordée",
  "approval.reject": "Approbation refusée",
  "role.update": "Rôle modifié",
  "login.success": "Connexion réussie",
  "login.failed": "Échec connexion",
};

export const SECRET_KIND_LABELS: Record<SecretKind, string> = {
  api_key: "Clé API",
  oauth_token: "Token OAuth",
  webhook_secret: "Webhook",
  ssh_key: "Clé SSH",
  db_password: "Mot de passe DB",
};
