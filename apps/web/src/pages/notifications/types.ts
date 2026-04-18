export type NotificationChannel = "in_app" | "email" | "slack" | "discord";

export type NotificationSeverity = "info" | "warning" | "critical" | "success";

export type NotificationCategory =
  | "alert_underperformance"
  | "alert_budget_critical"
  | "alert_mission_blocked"
  | "alert_agent_idle"
  | "mission_assigned"
  | "mission_status_changed"
  | "mention"
  | "approval_requested"
  | "system";

export interface NotificationItem {
  id: string;
  organisationId: string;
  type: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  body: string | null;
  data: Record<string, unknown>;
  recipientUserId: string | null;
  recipientAgentId: string | null;
  agentName: string | null;
  channelsSent: NotificationChannel[];
  readAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface NotificationPreference {
  channel: NotificationChannel;
  eventType: NotificationCategory;
  enabled: boolean;
}

export const NOTIFICATION_EVENTS: NotificationCategory[] = [
  "alert_underperformance",
  "alert_budget_critical",
  "alert_mission_blocked",
  "alert_agent_idle",
  "mission_assigned",
  "mission_status_changed",
  "mention",
  "approval_requested",
  "system",
];

export const NOTIFICATION_CHANNELS: NotificationChannel[] = ["in_app", "email", "slack", "discord"];
