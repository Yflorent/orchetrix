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

const now = new Date();
function ago(minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

export const mockNotifications: NotificationItem[] = [
  {
    id: "n1",
    organisationId: "default",
    type: "alert_budget_critical",
    severity: "critical",
    title: "Budget critique : Director AI",
    body: "L'agent \"Director AI\" a utilisé 93% de son budget mensuel (55 800 / 60 000 centimes).",
    data: { agentId: "a6", agentName: "Director AI", percentUsed: 93 },
    recipientUserId: null,
    recipientAgentId: null,
    agentName: "Director AI",
    channelsSent: ["in_app", "email", "slack"],
    readAt: null,
    archivedAt: null,
    createdAt: ago(8),
  },
  {
    id: "n2",
    organisationId: "default",
    type: "mention",
    severity: "info",
    title: "Mention de @Sophie QA",
    body: "Sophie QA vous a mentionné dans la mission ORC-156 : « Tests E2E flux missions ».",
    data: { missionId: "m156", agentId: "a2" },
    recipientUserId: "u1",
    recipientAgentId: null,
    agentName: "Sophie QA",
    channelsSent: ["in_app"],
    readAt: null,
    archivedAt: null,
    createdAt: ago(22),
  },
  {
    id: "n3",
    organisationId: "default",
    type: "alert_mission_blocked",
    severity: "warning",
    title: "Mission bloquée : ORC-142",
    body: "« Implémenter l'auth OAuth2 » est bloquée depuis plus de 24h.",
    data: { missionId: "m142", identifier: "ORC-142" },
    recipientUserId: null,
    recipientAgentId: null,
    agentName: null,
    channelsSent: ["in_app", "email"],
    readAt: null,
    archivedAt: null,
    createdAt: ago(45),
  },
  {
    id: "n4",
    organisationId: "default",
    type: "mission_assigned",
    severity: "info",
    title: "Nouvelle mission assignée",
    body: "ORC-204 « Refondre la page d'accueil » vous a été assignée.",
    data: { missionId: "m204", identifier: "ORC-204" },
    recipientUserId: "u1",
    recipientAgentId: null,
    agentName: null,
    channelsSent: ["in_app", "email"],
    readAt: ago(60),
    archivedAt: null,
    createdAt: ago(95),
  },
  {
    id: "n5",
    organisationId: "default",
    type: "alert_agent_idle",
    severity: "warning",
    title: "Agent inactif : Karim Backend",
    body: "L'agent « Karim Backend » n'a pas eu d'activité depuis plus de 24h.",
    data: { agentId: "a4", agentName: "Karim Backend" },
    recipientUserId: null,
    recipientAgentId: null,
    agentName: "Karim Backend",
    channelsSent: ["in_app", "slack"],
    readAt: ago(120),
    archivedAt: null,
    createdAt: ago(150),
  },
  {
    id: "n6",
    organisationId: "default",
    type: "approval_requested",
    severity: "info",
    title: "Approbation requise",
    body: "Le pulse #3287 (Director AI) demande votre validation avant de poursuivre.",
    data: { pulseId: "p3287", agentId: "a6" },
    recipientUserId: "u1",
    recipientAgentId: null,
    agentName: "Director AI",
    channelsSent: ["in_app", "email", "slack"],
    readAt: null,
    archivedAt: null,
    createdAt: ago(180),
  },
  {
    id: "n7",
    organisationId: "default",
    type: "mission_status_changed",
    severity: "success",
    title: "Mission terminée : ORC-110",
    body: "« Setup CI/CD » est passée en statut Terminé.",
    data: { missionId: "m110", identifier: "ORC-110" },
    recipientUserId: "u1",
    recipientAgentId: null,
    agentName: null,
    channelsSent: ["in_app"],
    readAt: ago(220),
    archivedAt: null,
    createdAt: ago(240),
  },
  {
    id: "n8",
    organisationId: "default",
    type: "alert_underperformance",
    severity: "warning",
    title: "Sous-performance détectée",
    body: "Seulement 2 mission(s) complétée(s) sur les 7 derniers jours (seuil : 3).",
    data: { completed: 2, threshold: 3, periodDays: 7 },
    recipientUserId: null,
    recipientAgentId: null,
    agentName: null,
    channelsSent: ["in_app", "email"],
    readAt: ago(360),
    archivedAt: null,
    createdAt: ago(420),
  },
  {
    id: "n9",
    organisationId: "default",
    type: "system",
    severity: "info",
    title: "Maintenance planifiée",
    body: "Une fenêtre de maintenance est planifiée le 20/04 entre 02h et 04h UTC.",
    data: {},
    recipientUserId: "u1",
    recipientAgentId: null,
    agentName: null,
    channelsSent: ["in_app", "email"],
    readAt: null,
    archivedAt: null,
    createdAt: ago(720),
  },
  {
    id: "n10",
    organisationId: "default",
    type: "mention",
    severity: "info",
    title: "Mention de @Claude Dev",
    body: "Claude Dev a répondu à votre commentaire sur ORC-99.",
    data: { missionId: "m99", agentId: "a1" },
    recipientUserId: "u1",
    recipientAgentId: null,
    agentName: "Claude Dev",
    channelsSent: ["in_app"],
    readAt: ago(1300),
    archivedAt: null,
    createdAt: ago(1320),
  },
];

const ALL_EVENTS: NotificationCategory[] = [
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

const ALL_CHANNELS: NotificationChannel[] = ["in_app", "email", "slack", "discord"];

export const mockPreferences: NotificationPreference[] = ALL_CHANNELS.flatMap((channel) =>
  ALL_EVENTS.map((eventType) => ({
    channel,
    eventType,
    enabled:
      channel === "in_app"
        ? true
        : channel === "email"
          ? !["mission_status_changed", "system"].includes(eventType)
          : channel === "slack"
            ? eventType.startsWith("alert_") || eventType === "mention"
            : false,
  })),
);

export const NOTIFICATION_EVENTS = ALL_EVENTS;
export const NOTIFICATION_CHANNELS = ALL_CHANNELS;
