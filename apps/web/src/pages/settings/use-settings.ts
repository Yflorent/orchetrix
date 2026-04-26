import { useCallback, useEffect, useState } from "react";
import { useCurrentOrgId } from "../../lib/org-context.js";
import { apiFetch, ApiError } from "../../lib/api.js";

export type CredentialType = "api_key" | "oauth";

export interface ApiKeyEntry {
  id: string;
  provider: string;
  label: string;
  baseUrl: string | null;
  maskedKey: string;
  credentialType: CredentialType;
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
    credentialType?: CredentialType;
  }) => Promise<boolean>;
  deleteKey: (provider: string) => Promise<boolean>;
  testConnection: (data: {
    provider: string;
    apiKey: string;
    baseUrl?: string;
    credentialType?: CredentialType;
  }) => Promise<TestResult>;
  clearTestResult: () => void;
  clearError: () => void;
  refresh: () => void;
}

export function useSettings(): UseSettingsResult {
  const orgId = useCurrentOrgId();
  const [keys, setKeys] = useState<ApiKeyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchKeys = useCallback(() => {
    setLoading(true);

    apiFetch<{ items: ApiKeyEntry[] }>(
      `/api/v1/organisations/${orgId}/settings/api-keys`,
    )
      .then((data) => {
        setKeys(data.items);
        setLoading(false);
      })
      .catch(() => {
        setKeys([]);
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
      credentialType?: CredentialType;
    }): Promise<boolean> => {
      setSaving(true);
      setError(null);
      // OAuth tokens for Anthropic live under a distinct vault slot so both a
      // classic API key and an OAuth token can coexist for the same org.
      const storageSlug =
        data.provider === "anthropic" && data.credentialType === "oauth"
          ? "anthropic-oauth"
          : data.provider;
      const body = {
        ...data,
        provider: storageSlug,
      };
      try {
        await apiFetch(
          `/api/v1/organisations/${orgId}/settings/api-keys/${storageSlug}`,
          {
            method: "PUT",
            body: JSON.stringify(body),
          },
        );
        fetchKeys();
        return true;
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 403) {
            setError("Droits administrateur requis pour gérer les clés API.");
          } else if (err.status === 401) {
            setError("Session expirée. Veuillez vous reconnecter.");
          } else {
            setError(err.message || `Erreur serveur (${err.status}). Veuillez réessayer.`);
          }
        } else {
          setError("Impossible de contacter le serveur. Vérifiez votre connexion.");
        }
        return false;
      } finally {
        setSaving(false);
      }
    },
    [orgId, fetchKeys],
  );

  const deleteKey = useCallback(
    async (provider: string): Promise<boolean> => {
      setError(null);
      try {
        await apiFetch(
          `/api/v1/organisations/${orgId}/settings/api-keys/${provider}`,
          { method: "DELETE" },
        );
        fetchKeys();
        return true;
      } catch (err) {
        const status = err instanceof ApiError ? err.status : "?";
        setError(`Impossible de supprimer la clé (${status}).`);
        return false;
      }
    },
    [orgId, fetchKeys],
  );

  const testConnection = useCallback(
    async (data: {
      provider: string;
      apiKey: string;
      baseUrl?: string;
      credentialType?: CredentialType;
    }): Promise<TestResult> => {
      setTesting(true);
      setTestResult(null);
      const storageSlug =
        data.provider === "anthropic" && data.credentialType === "oauth"
          ? "anthropic-oauth"
          : data.provider;
      try {
        const result = await apiFetch<TestResult>(
          `/api/v1/organisations/${orgId}/settings/api-keys/test`,
          {
            method: "POST",
            body: JSON.stringify({ ...data, provider: storageSlug }),
          },
        );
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
    [orgId],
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
