import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";
import type {
  ApprovalItem,
  AuditEntry,
  Permission,
  RoleRow,
  SecretItem,
} from "./types.js";

interface GovernanceState {
  approvals: ApprovalItem[];
  roles: RoleRow[];
  audit: AuditEntry[];
  secrets: SecretItem[];
  loading: boolean;
  error: string | null;
  lastRefresh: Date;
}

interface GovernanceData {
  approvals: ApprovalItem[];
  roles: RoleRow[];
  audit: AuditEntry[];
  secrets: SecretItem[];
}

interface UseGovernanceResult extends GovernanceState {
  refresh: () => void;
  decideApproval: (id: string, approve: boolean, reason: string) => void;
  togglePermission: (roleId: string, permission: Permission) => void;
  duplicateRole: (roleId: string) => void;
  revealSecret: (id: string) => Promise<string>;
  rotateSecret: (id: string) => void;
  deleteSecret: (id: string) => void;
}

function swallow(_err: unknown): void {}

export function useGovernance(pollIntervalMs = 60_000): UseGovernanceResult {
  const orgId = useCurrentOrgId();
  const queryClient = useQueryClient();
  const queryKey = ["governance", orgId];

  const { data, isLoading: loading, error, dataUpdatedAt, refetch } = useQuery({
    queryKey,
    queryFn: async (): Promise<GovernanceData> => {
      const [ap, rl, au, sc] = await Promise.all([
        apiFetch<{ data: ApprovalItem[] }>(`/api/v1/organisations/${orgId}/approval-requests`).catch(() => null),
        apiFetch<{ data: RoleRow[] }>(`/api/v1/organisations/${orgId}/rbac/roles`).catch(() => null),
        apiFetch<{ data: AuditEntry[] }>(`/api/v1/organisations/${orgId}/audit-logs?limit=50`).catch(() => null),
        apiFetch<{ data: SecretItem[] }>(`/api/v1/organisations/${orgId}/secrets`).catch(() => null),
      ]);
      return {
        approvals: ap?.data ?? [],
        roles: rl?.data ?? [],
        audit: au?.data ?? [],
        secrets: sc?.data ?? [],
      };
    },
    refetchInterval: pollIntervalMs,
  });

  const optimisticUpdate = useCallback(
    (updater: (prev: GovernanceData) => GovernanceData) => {
      queryClient.setQueryData(queryKey, (old: GovernanceData | undefined) => {
        if (!old) return old;
        return updater(old);
      });
    },
    [queryClient, queryKey],
  );

  const decideApproval = useCallback((id: string, approve: boolean, reason: string) => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === id
          ? { ...a, status: approve ? "approved" as const : "rejected" as const, decisionReason: reason, decidedAt: nowIso }
          : a,
      ),
    }));
    fetch(`/api/v1/organisations/${orgId}/approval-requests/${id}/decide`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ approve, reason }),
    }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  const togglePermission = useCallback((roleId: string, permission: Permission) => {
    optimisticUpdate((prev) => ({
      ...prev,
      roles: prev.roles.map((r) => {
        if (r.id !== roleId) return r;
        const has = r.permissions.includes(permission);
        return {
          ...r,
          permissions: has ? r.permissions.filter((p) => p !== permission) : [...r.permissions, permission],
        };
      }),
    }));
    fetch(`/api/v1/organisations/${orgId}/rbac/roles/${roleId}/permissions`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ permission, toggle: true }),
    }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  const duplicateRole = useCallback((roleId: string) => {
    optimisticUpdate((prev) => {
      const src = prev.roles.find((r) => r.id === roleId);
      if (!src) return prev;
      const clone: RoleRow = {
        ...src,
        id: `r${Date.now()}`,
        name: `${src.name} (copie)`,
        scope: "custom",
        memberCount: 0,
        inheritsFromId: src.id,
      };
      return { ...prev, roles: [...prev.roles, clone] };
    });
  }, [optimisticUpdate]);

  const revealSecret = useCallback(async (id: string): Promise<string> => {
    try {
      const res = await fetch(`/api/v1/organisations/${orgId}/secrets/${id}/reveal`, { method: "POST" });
      if (res.ok) {
        const body = await res.json();
        return body.value ?? "";
      }
    } catch {
      // ignore
    }
    return "";
  }, [orgId]);

  const rotateSecret = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    optimisticUpdate((prev) => ({
      ...prev,
      secrets: prev.secrets.map((sec) =>
        sec.id === id ? { ...sec, lastRotatedAt: nowIso, accessCount30d: 0 } : sec,
      ),
    }));
    fetch(`/api/v1/organisations/${orgId}/secrets/${id}/rotate`, { method: "POST" }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  const deleteSecret = useCallback((id: string) => {
    optimisticUpdate((prev) => ({
      ...prev,
      secrets: prev.secrets.filter((sec) => sec.id !== id),
    }));
    fetch(`/api/v1/organisations/${orgId}/secrets/${id}`, { method: "DELETE" }).catch(swallow);
  }, [optimisticUpdate, orgId]);

  return {
    approvals: data?.approvals ?? [],
    roles: data?.roles ?? [],
    audit: data?.audit ?? [],
    secrets: data?.secrets ?? [],
    loading,
    error: error ? (error instanceof Error ? error.message : "Erreur inconnue") : null,
    lastRefresh: new Date(dataUpdatedAt),
    refresh: () => { refetch(); },
    decideApproval,
    togglePermission,
    duplicateRole,
    revealSecret,
    rotateSecret,
    deleteSecret,
  };
}
