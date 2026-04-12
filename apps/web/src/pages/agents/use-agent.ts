import { useEffect, useState } from "react";
import type { AgentDetail } from "@orchestrix/shared";

interface UseAgentResult {
  agent: AgentDetail | null;
  loading: boolean;
  error: string | null;
}

export function useAgent(id: string | undefined): UseAgentResult {
  const [agent, setAgent] = useState<AgentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError("Identifiant agent manquant");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/v1/agents/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<AgentDetail>;
      })
      .then((data) => {
        if (!cancelled) {
          setAgent(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erreur inconnue");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return { agent, loading, error };
}
