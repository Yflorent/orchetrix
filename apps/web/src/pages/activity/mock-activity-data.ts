import type { HeatmapAgent, HeatmapCell, PulseDetail } from "@orchestrix/ui";

const AGENT_NAMES = [
  "CEO",
  "Frontend Tech Lead",
  "Component Engineer",
  "Backend Architect",
  "DevOps Engineer",
  "QA Engineer",
  "Data Analyst",
  "UX Designer",
];

const ACTIONS = [
  "heartbeat:run",
  "issue:checkout",
  "issue:comment",
  "issue:update",
  "code:commit",
  "code:review",
  "deploy:staging",
  "test:run",
  "doc:generate",
  "build:trigger",
];

export function generateMockAgents(): HeatmapAgent[] {
  return AGENT_NAMES.map((name, i) => ({
    id: `agent-${i}`,
    name,
    role: i === 0 ? "ceo" : i < 3 ? "engineer" : "specialist",
  }));
}

export function generateMockCells(
  agents: HeatmapAgent[],
  days: number
): HeatmapCell[] {
  const cells: HeatmapCell[] = [];
  const today = new Date();

  for (const agent of agents) {
    for (let d = days - 1; d >= 0; d--) {
      const date = new Date(today);
      date.setDate(date.getDate() - d);
      const dateStr = date.toISOString().split("T")[0]!;

      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      const baseActivity = isWeekend ? 2 : 8;
      const variance = Math.random();
      const count = Math.max(
        0,
        Math.round(baseActivity * variance * (1 + Math.random()))
      );

      if (count > 0) {
        cells.push({
          date: dateStr,
          agentId: agent.id,
          count,
          cost: +(count * (0.01 + Math.random() * 0.05)).toFixed(3),
        });
      }
    }
  }
  return cells;
}

export function generateMockPulses(
  agentId: string,
  date: string,
  count: number
): PulseDetail[] {
  const pulses: PulseDetail[] = [];
  for (let i = 0; i < count; i++) {
    const hour = 8 + Math.floor(Math.random() * 10);
    const minute = Math.floor(Math.random() * 60);
    pulses.push({
      id: `pulse-${agentId}-${date}-${i}`,
      timestamp: `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`,
      action: ACTIONS[Math.floor(Math.random() * ACTIONS.length)]!,
      duration: Math.round(500 + Math.random() * 30000),
      cost: +(0.001 + Math.random() * 0.05).toFixed(4),
      status: Math.random() > 0.1 ? "success" : Math.random() > 0.5 ? "error" : "warning",
    });
  }
  return pulses.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}
