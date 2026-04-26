import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { apiFetch } from "../lib/api.js";
import { useCurrentOrgId } from "../lib/org-context.js";

interface OrgBudget {
  organisationId: string;
  period: string;
  monthlyCents: number;
  spentCents: number;
  remaining: number;
  percentUsed: number;
  alertThreshold: number;
  pauseThreshold: number;
}

interface BudgetUpdatePayload {
  orgId: string;
  spentCents: number;
  monthlyCents: number;
  percentUsed: number;
  period: string;
}

interface BudgetAlertPayload {
  orgId: string;
  level: "warning" | "critical";
  percentUsed: number;
  message: string;
  agentId?: string;
  agentName?: string;
}

export function useBudget() {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [lastAlert, setLastAlert] = useState<BudgetAlertPayload | null>(null);

  const QUERY_KEY = ["org-budget", orgId];

  const { data: budget, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => apiFetch<OrgBudget>(`/api/v1/organisations/${orgId}/budget`),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const token = localStorage.getItem("orchestrix_token");
    if (!token) return;

    const wsUrl = window.location.origin;
    const socket = io(wsUrl, {
      path: "/ws",
      auth: { token },
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
    });
    socketRef.current = socket;

    socket.on("budget:updated", (payload: BudgetUpdatePayload) => {
      if (payload.orgId !== orgId) return;
      queryClient.setQueryData(QUERY_KEY, (old: OrgBudget | undefined) => {
        if (!old) return old;
        return {
          ...old,
          spentCents: payload.spentCents,
          monthlyCents: payload.monthlyCents,
          percentUsed: payload.percentUsed,
          remaining: Math.max(0, payload.monthlyCents - payload.spentCents),
          period: payload.period,
        };
      });
    });

    socket.on("budget:alert", (payload: BudgetAlertPayload) => {
      if (payload.orgId !== orgId) return;
      setLastAlert(payload);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [orgId, queryClient, QUERY_KEY]);

  const dismissAlert = () => setLastAlert(null);

  return {
    budget: budget ?? null,
    isLoading,
    lastAlert,
    dismissAlert,
  };
}
