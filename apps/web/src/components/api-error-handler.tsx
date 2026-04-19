import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "./toast-provider.js";
import { ApiError } from "../lib/api.js";

export function ApiErrorHandler() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const cache = queryClient.getQueryCache();
    const unsubscribe = cache.subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;

      const error = event.action.error;
      if (!(error instanceof ApiError)) return;

      if (error.status === 403) {
        navigate("/errors/403", { replace: true });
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
      if (error.status === 404) {
        return;
      }
      toast({
        title: `Erreur ${error.status}`,
        description: error.message,
        variant: "error",
      });
    });

    return unsubscribe;
  }, [queryClient, toast, navigate]);

  return null;
}
