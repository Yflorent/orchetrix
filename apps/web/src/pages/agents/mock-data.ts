import type { AgentDetail } from "@orchestrix/shared";

export const MOCK_AGENT: AgentDetail = {
  id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  organisationId: "org-001",
  name: "Lead Dev",
  title: "Developpeur principal",
  role: "lead",
  icon: null,
  status: "running",
  reportsTo: "manager-001",
  adapterType: "claude_local",
  adapterConfig: {},
  budgetMonthlyCents: 50000,
  spentMonthlyCents: 23400,
  pulseConfig: { enabled: true, intervalSec: 3600, maxConcurrentRuns: 1 },
  capabilitiesSummary: "TypeScript, React, Node.js, PostgreSQL, CI/CD",
  lastPulseAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  pauseReason: null,
  pausedAt: null,
  createdAt: "2026-03-15T10:00:00Z",
  updatedAt: new Date().toISOString(),
  capabilities: [
    { id: "1", name: "Backend API", level: 5 },
    { id: "2", name: "Frontend React", level: 4 },
    { id: "3", name: "Base de donnees", level: 4 },
    { id: "4", name: "DevOps", level: 3 },
    { id: "5", name: "Tests", level: 4 },
  ],
  hierarchy: {
    manager: {
      id: "manager-001",
      name: "VP Engineering",
      title: "Vice-President Engineering",
      role: "vp",
      icon: null,
      status: "idle",
    },
    subordinates: [
      { id: "sub-001", name: "Dev Frontend", title: "Developpeur Frontend", role: "developer", icon: null, status: "running" },
      { id: "sub-002", name: "Dev Backend", title: "Developpeur Backend", role: "developer", icon: null, status: "idle" },
    ],
  },
  metrics: {
    missionsCompleted: 47,
    missionsCompletedThisMonth: 8,
    successRate: 94,
    averageTimeHours: 1.8,
    averageTimeDeltaHours: -0.3,
    inProgress: 3,
    inProgressHighPriority: 1,
  },
  recentMissions: [
    { id: "m1", title: "API Agents v2", status: "in_progress", durationLabel: "3j (en cours)", date: "10 avr." },
    { id: "m2", title: "Configuration infra", status: "done", durationLabel: "2.5 jours", date: "7 avr." },
    { id: "m3", title: "Migration base donnees", status: "done", durationLabel: "1 jour", date: "4 avr." },
    { id: "m4", title: "Auth middleware", status: "done", durationLabel: "1.5 jours", date: "2 avr." },
    { id: "m5", title: "Setup CI/CD pipeline", status: "done", durationLabel: "2 jours", date: "30 mars" },
  ],
};

export const MOCK_AGENTS: AgentDetail[] = [
  MOCK_AGENT,
  {
    ...MOCK_AGENT,
    id: "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    name: "UX Designer",
    title: "Designer UX/UI",
    role: "designer",
    status: "idle",
    capabilities: [
      { id: "10", name: "UI Design", level: 5 },
      { id: "11", name: "Prototypage", level: 4 },
      { id: "12", name: "User Research", level: 3 },
    ],
    metrics: { ...MOCK_AGENT.metrics, missionsCompleted: 32, successRate: 91, inProgress: 1, inProgressHighPriority: 0 },
    recentMissions: MOCK_AGENT.recentMissions.slice(0, 3),
  },
];
