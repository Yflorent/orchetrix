import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "./toast-provider.js";
import { ApiError } from "../lib/api.js";

export function ApiErrorHandler() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const lastShownAt = useRef<Record<string, number>>({});

  useEffect(() => {
    const cache = queryClient.getQueryCache();
    const unsubscribe = cache.subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;

      const error = event.action.error;
      if (!(error instanceof ApiError)) return;

      // Silence common background errors — surface them as subtle toasts only
      if (error.status === 401 || error.status === 404) return;

      const key = `${error.status}:${error.message}`;
      const now = Date.now();
      if ((lastShownAt.current[key] ?? 0) > now - 5000) return;
      lastShownAt.current[key] = now;

      if (error.status === 403) {
        toast({
          title: "Accès refusé",
          description: error.message || "Permission manquante.",
          variant: "error",
        });
        return;
      }
      if (error.status === 500 || error.status >= 502) {
        toast({
          title: "Erreur serveur",
          description: "Le serveur a rencontré un problème. Veuillez réessayer.",
          variant: "error",
        });
        return;
      }
      toast({
        title: `Erreur ${error.status}`,
        description: error.message,
        variant: "error",
      });
    });

    return unsubscribe;
  }, [queryClient, toast]);

  return null;
}
