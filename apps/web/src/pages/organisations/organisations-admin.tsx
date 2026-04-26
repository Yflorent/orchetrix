import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { apiFetch } from "../../lib/api.js";
import { useOrgStore, useCurrentOrgIdOrNull } from "../../lib/org-context.js";

interface Organisation {
  id: string;
  name: string;
  slug: string;
  templateType: string;
  logoUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  settings?: {
    theme?: string;
    locale?: string;
    features?: string[];
    maxAgents?: number;
  };
}

interface OrgsResponse {
  data: Organisation[];
  pagination?: { total: number };
}

const TEMPLATE_LABELS: Record<string, string> = {
  startup: "Startup",
  agence: "Agence",
  enterprise: "Enterprise",
};

const TEMPLATE_COLORS: Record<string, string> = {
  startup: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  agence: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300",
  enterprise: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
};

export function OrganisationsAdminPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentOrgId = useCurrentOrgIdOrNull();
  const setCurrentOrgId = useOrgStore((s) => s.setCurrentOrgId);

  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["organisations", "admin", { showArchived }],
    queryFn: () =>
      apiFetch<OrgsResponse>(
        `/api/v1/organisations?limit=100&includeArchived=${showArchived}`,
      ),
  });

  const organisations = data?.data ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return organisations;
    return organisations.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.slug.toLowerCase().includes(q),
    );
  }, [organisations, search]);

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiFetch(`/api/v1/organisations/${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisations"] });
    },
  });

  function handleSelect(org: Organisation) {
    setCurrentOrgId(org.id);
    navigate("/dashboard");
  }

  function handleArchive(org: Organisation) {
    if (!confirm(`Archiver l'organisation "${org.name}" ?`)) return;
    archiveMutation.mutate(org.id);
    if (currentOrgId === org.id) setCurrentOrgId(null);
  }

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">
              Mes organisations
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              Sélectionnez l'organisation active ou créez-en une nouvelle.
            </p>
          </div>
          <Link
            to="/organisations/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--color-border-focus)] text-white text-sm font-medium hover:opacity-90"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Nouvelle organisation
          </Link>
        </header>

        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            type="search"
            placeholder="Rechercher par nom ou slug…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 px-3 py-2 text-sm rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]"
          />
          <label className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded"
            />
            Inclure les archivées
          </label>
        </div>

        {isLoading && (
          <div className="text-sm text-[var(--color-text-secondary)] py-8 text-center">
            Chargement…
          </div>
        )}

        {error && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-4 py-3">
            {error instanceof Error ? error.message : "Erreur de chargement"}
          </div>
        )}

        {!isLoading && !error && filtered.length === 0 && (
          <div className="text-center py-16 border border-dashed border-[var(--color-border)] rounded-xl">
            <p className="text-[var(--color-text-secondary)] mb-4">
              {organisations.length === 0
                ? "Aucune organisation. Créez votre première organisation pour démarrer."
                : "Aucun résultat pour cette recherche."}
            </p>
            {organisations.length === 0 && (
              <Link
                to="/organisations/new"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--color-border-focus)] text-white text-sm font-medium hover:opacity-90"
              >
                Créer une organisation
              </Link>
            )}
          </div>
        )}

        {filtered.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((org) => {
              const isActive = org.id === currentOrgId;
              const isArchived = Boolean(org.archivedAt);
              return (
                <motion.div
                  key={org.id}
                  layout
                  className={`relative rounded-xl border p-5 bg-[var(--color-bg-primary)] transition-shadow hover:shadow-md ${
                    isActive
                      ? "border-[var(--color-border-focus)] ring-2 ring-[var(--color-border-focus)] ring-opacity-30"
                      : "border-[var(--color-border)]"
                  } ${isArchived ? "opacity-60" : ""}`}
                >
                  {isActive && (
                    <span className="absolute top-3 right-3 text-xs font-medium px-2 py-0.5 rounded-full bg-[var(--color-border-focus)] text-white">
                      Actuelle
                    </span>
                  )}
                  {isArchived && !isActive && (
                    <span className="absolute top-3 right-3 text-xs font-medium px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                      Archivée
                    </span>
                  )}

                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-10 h-10 rounded-lg bg-[var(--color-bg-tertiary)] flex items-center justify-center text-[var(--color-text-primary)] font-bold">
                      {org.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-[var(--color-text-primary)] truncate">
                        {org.name}
                      </h3>
                      <p className="text-xs text-[var(--color-text-tertiary)] font-mono truncate">
                        /{org.slug}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mb-4">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        TEMPLATE_COLORS[org.templateType] ??
                        "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {TEMPLATE_LABELS[org.templateType] ?? org.templateType}
                    </span>
                    <span className="text-xs text-[var(--color-text-tertiary)]">
                      Créée {new Date(org.createdAt).toLocaleDateString("fr-FR")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {!isActive && !isArchived && (
                      <button
                        type="button"
                        onClick={() => handleSelect(org)}
                        className="px-3 py-1.5 text-sm rounded-md bg-[var(--color-border-focus)] text-white font-medium hover:opacity-90"
                      >
                        Sélectionner
                      </button>
                    )}
                    {isActive && (
                      <Link
                        to="/dashboard"
                        className="px-3 py-1.5 text-sm rounded-md bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)] font-medium hover:bg-[var(--color-border)]"
                      >
                        Ouvrir
                      </Link>
                    )}
                    <Link
                      to={`/organisations/${org.id}/settings`}
                      className="px-3 py-1.5 text-sm rounded-md border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"
                    >
                      Paramètres
                    </Link>
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() => handleArchive(org)}
                        disabled={archiveMutation.isPending}
                        className="ml-auto text-sm text-red-600 hover:text-red-700 font-medium disabled:opacity-50"
                        title="Archiver"
                      >
                        Archiver
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
