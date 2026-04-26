import { useQueryClient } from "@tanstack/react-query";
import { useCurrentOrgId } from "./org-context.js";
import { useRealtimeEvent } from "./realtime.js";

interface MissionUpdatePayload {
  missionId: string;
  organisationId: string;
  status?: string;
  assigneeAgentId?: string | null;
}

interface PulseUpdatePayload {
  pulseId: string;
  agentId: string;
  organisationId: string;
  missionId: string | null;
  status: string;
  finishedAt: string | null;
}

interface AgentUpdatePayload {
  agentId: string;
  organisationId: string;
  status: string;
  lastPulseAt?: string | null;
}

/**
 * Global invalidation sink mounted at the app layout. Without this, a
 * `pulse:updated` event that arrives while the user is on the missions page
 * (where `usePulses` is not mounted) would be silently dropped and the pulse
 * list would still be stale next time they visit it. Invalidating at the
 * layout level keeps every cached list consistent regardless of route.
 */
export function useGlobalRealtime() {
  const qc = useQueryClient();
  const orgId = useCurrentOrgId();

  useRealtimeEvent<PulseUpdatePayload>("pulse:updated", (payload) => {
    if (payload.organisationId !== orgId) return;
    qc.invalidateQueries({ queryKey: ["pulses"] });
    qc.invalidateQueries({ queryKey: ["pulse-run", payload.pulseId] });
    qc.invalidateQueries({ queryKey: ["pulse-run-logs", payload.pulseId] });
    qc.invalidateQueries({ queryKey: ["agent-pulses", payload.agentId] });
    qc.invalidateQueries({ queryKey: ["agent", payload.agentId] });
    if (payload.missionId) {
      qc.invalidateQueries({ queryKey: ["missions"] });
      qc.invalidateQueries({ queryKey: ["mission", payload.missionId] });
    }
  });

  useRealtimeEvent<MissionUpdatePayload>("mission:updated", (payload) => {
    if (payload.organisationId !== orgId) return;
    qc.invalidateQueries({ queryKey: ["missions"] });
    qc.invalidateQueries({ queryKey: ["mission", payload.missionId] });
  });

  useRealtimeEvent<AgentUpdatePayload>("agent:updated", (payload) => {
    if (payload.organisationId !== orgId) return;
    qc.invalidateQueries({ queryKey: ["agents-list", orgId] });
    qc.invalidateQueries({ queryKey: ["agents-for-pulse", orgId] });
    qc.invalidateQueries({ queryKey: ["agent", payload.agentId] });
    qc.invalidateQueries({ queryKey: ["agent-pulses", payload.agentId] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  });
}
