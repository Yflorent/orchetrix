import { useCallback, useEffect, useRef, useState } from "react";
import { useCurrentOrgId } from "../../lib/org-context.js";

export interface ApiKeyEntry {
  id: string;
  provider: string;
  label: string;
  baseUrl: string | null;
  maskedKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestResult {
  success: boolean;
  message: string;
}

interface UseSettingsResult {
  keys: ApiKeyEntry[];
  loading: boolean;
  saving: boolean;
  testing: boolean;
  testResult: TestResult | null;
  error: string | null;
  saveKey: (data: {
    provider: string;
    apiKey: string;
    label?: string;
    baseUrl?: string;
  }) => Promise<boolean>;
  deleteKey: (provider: string) => Promise<boolean>;
  testConnection: (data: {
    provider: string;
    apiKey: string;
    baseUrl?: string;
  }) => Promise<TestResult>;
  clearTestResult: () => void;
  clearError: () => void;
  refresh: () => void;
}

const MOCK_KEYS: ApiKeyEntry[] = [];

export function useSettings(): UseSettingsResult {
  const orgId = useCurrentOrgId();
  const [keys, setKeys] = useState<ApiKeyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mockRef = useRef<ApiKeyEntry[]>(MOCK_KEYS);

  const fetchKeys = useCallback(() => {
    setLoading(true);

    fetch(`/api/v1/organisations/${orgId}/settings/api-keys`)
      .then((res) => {
        if (!res.ok) throw new Error(`Error ${res.status}`);
        return res.json() as Promise<{ items: ApiKeyEntry[] }>;
      })
      .then((data) => {
        setKeys(data.items);
        setLoading(false);
      })
      .catch(() => {
        setKeys(mockRef.current);
        setLoading(false);
      });
  }, [orgId]);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  const saveKey = useCallback(
    async (data: {
      provider: string;
      apiKey: string;
      label?: string;
      baseUrl?: string;
    }): Promise<boolean> => {
      setSaving(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/organisations/${orgId}/settings/api-keys/${data.provider}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          },
        );
        if (!res.ok) {
          if (res.status === 403) {
            setError("Droits administrateur requis pour gérer les clés API.");
          } else if (res.status === 401) {
            setError("Session expirée. Veuillez vous reconnecter.");
          } else {
            const body = await res.json().catch(() => null);
            setError(body?.message ?? `Erreur serveur (${res.status}). Veuillez réessayer.`);
          }
          return false;
        }
        fetchKeys();
        return true;
      } catch {
        setError("Impossible de contacter le serveur. Vérifiez votre connexion.");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [fetchKeys],
  );

  const deleteKey = useCallback(
    async (provider: string): Promise<boolean> => {
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/organisations/${orgId}/settings/api-keys/${provider}`,
          { method: "DELETE" },
        );
        if (!res.ok && res.status !== 204) {
          setError(`Impossible de supprimer la clé (${res.status}).`);
          return false;
        }
        fetchKeys();
        return true;
      } catch {
        setError("Impossible de contacter le serveur. Vérifiez votre connexion.");
        return false;
      }
    },
    [fetchKeys],
  );

  const testConnection = useCallback(
    async (data: {
      provider: string;
      apiKey: string;
      baseUrl?: string;
    }): Promise<TestResult> => {
      setTesting(true);
      setTestResult(null);
      try {
        const res = await fetch(
          `/api/v1/organisations/${orgId}/settings/api-keys/test`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          },
        );
        if (!res.ok) throw new Error(`Error ${res.status}`);
        const result = (await res.json()) as TestResult;
        setTestResult(result);
        return result;
      } catch {
        const result: TestResult = {
          success: false,
          message: "Connection test failed",
        };
        setTestResult(result);
        return result;
      } finally {
        setTesting(false);
      }
    },
    [],
  );

  return {
    keys,
    loading,
    saving,
    testing,
    testResult,
    error,
    saveKey,
    deleteKey,
    testConnection,
    clearTestResult: () => setTestResult(null),
    clearError: () => setError(null),
    refresh: fetchKeys,
  };
}
