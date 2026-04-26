import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router";
import { motion } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";

interface Organisation {
  id: string;
  name: string;
  slug: string;
  templateType: string;
  settings: Record<string, unknown>;
  logoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

function useOrganisation(id: string | undefined) {
  return useQuery({
    queryKey: ["organisation", id],
    queryFn: () => apiFetch<Organisation>(`/api/v1/organisations/${id}`),
    enabled: !!id,
  });
}

const TEMPLATE_LABELS: Record<string, string> = {
  startup: "Startup",
  agence: "Agence",
  enterprise: "Enterprise",
};

export function OrganisationSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data: org, isLoading, error } = useOrganisation(id);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [workspacePath, setWorkspacePath] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    if (!org) return;
    setName(org.name);
    setSlug(org.slug);
    setLogoUrl(org.logoUrl ?? "");
    const ws = org.settings?.workspace as { cwd?: string; repoUrl?: string } | undefined;
    setWorkspacePath(ws?.cwd ?? "");
    setRepoUrl(ws?.repoUrl ?? "");
  }, [org]);

  const updateMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiFetch<Organisation>(`/api/v1/organisations/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organisation", id] });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    },
    onError: () => {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    },
  });

  const handleSave = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!name.trim() || !slug.trim() || !org) return;
      setSaveStatus("saving");

      const settings = { ...org.settings };
      if (workspacePath.trim() || repoUrl.trim()) {
        settings.workspace = {
          ...(workspacePath.trim() ? { cwd: workspacePath.trim() } : {}),
          ...(repoUrl.trim() ? { repoUrl: repoUrl.trim() } : {}),
        };
      } else {
        delete settings.workspace;
      }

      updateMutation.mutate({
        name: name.trim(),
        slug: slug.trim(),
        logoUrl: logoUrl.trim() || null,
        settings,
      });
    },
    [name, slug, logoUrl, workspacePath, repoUrl, org, updateMutation],
  );

  if (isLoading) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-8 animate-pulse">
        <div className="h-8 w-64 bg-[var(--color-bg-tertiary)] rounded mb-8" />
        <div className="space-y-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 bg-[var(--color-bg-tertiary)] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
            <span className="text-red-600 text-xl font-bold">!</span>
          </div>
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">
            Organisation introuvable
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {error instanceof Error ? error.message : "Erreur inconnue"}
          </p>
        </div>
      </div>
    );
  }

  const settings = org.settings as Record<string, unknown>;
  const features = (settings?.features as string[]) ?? [];

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">
      <header className="h-14 border-b border-[var(--color-border)] bg-[var(--color-bg-primary)] sticky top-0 z-10 flex items-center px-6 gap-3">
        <Link
          to="/organisations/orgchart"
          className="text-sm text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          &larr; Organisations
        </Link>
        <span className="text-[var(--color-text-tertiary)]">/</span>
        <h1 className="text-base font-semibold tracking-tight text-[var(--color-text-primary)]">
          Parametres
        </h1>
      </header>

      <motion.div
        className="max-w-[720px] mx-auto px-4 sm:px-6 py-8"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 rounded-xl bg-[var(--color-bg-tertiary)] flex items-center justify-center text-xl font-bold text-[var(--color-text-secondary)]">
            {org.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
              {org.name}
            </h2>
            <p className="text-sm text-[var(--color-text-tertiary)]">
              {TEMPLATE_LABELS[org.templateType] ?? org.templateType} &middot; Cree le{" "}
              {new Date(org.createdAt).toLocaleDateString("fr-FR")}
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-8">
          <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
              Informations generales
            </h3>
            <div className="space-y-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-name" className="text-sm font-medium text-[var(--color-text-primary)]">
                  Nom
                </label>
                <input
                  id="org-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={255}
                  className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-slug" className="text-sm font-medium text-[var(--color-text-primary)]">
                  Identifiant (slug)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-[var(--color-text-tertiary)] shrink-0">
                    orchestrix.app/
                  </span>
                  <input
                    id="org-slug"
                    type="text"
                    value={slug}
                    onChange={(e) =>
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]/g, ""),
                      )
                    }
                    required
                    maxLength={63}
                    className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] font-mono shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-logo" className="text-sm font-medium text-[var(--color-text-primary)]">
                  Logo URL{" "}
                  <span className="text-[var(--color-text-tertiary)] font-normal">(optionnel)</span>
                </label>
                <input
                  id="org-logo"
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)]"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
              Workspace
            </h3>
            <div className="space-y-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-cwd" className="text-sm font-medium text-[var(--color-text-primary)]">
                  Dossier local{" "}
                  <span className="text-[var(--color-text-tertiary)] font-normal">(optionnel)</span>
                </label>
                <input
                  id="org-cwd"
                  type="text"
                  value={workspacePath}
                  onChange={(e) => setWorkspacePath(e.target.value)}
                  placeholder="/chemin/vers/le/projet"
                  className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] font-mono shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)]"
                />
                <p className="text-xs text-[var(--color-text-tertiary)]">
                  Chemin vers le dossier de travail local des agents.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="org-repo" className="text-sm font-medium text-[var(--color-text-primary)]">
                  Depot GitHub{" "}
                  <span className="text-[var(--color-text-tertiary)] font-normal">(optionnel)</span>
                </label>
                <input
                  id="org-repo"
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/org/repo"
                  className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] font-mono shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)]"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
              Fonctionnalites actives
            </h3>
            {features.length === 0 ? (
              <p className="text-sm text-[var(--color-text-tertiary)]">
                Aucune fonctionnalite configuree.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {features.map((f) => (
                  <span
                    key={f}
                    className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700"
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}
          </section>

          <div className="flex items-center gap-3">
            <motion.button
              type="submit"
              disabled={saveStatus === "saving" || !name.trim() || !slug.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg font-medium h-11 px-6 text-sm text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:pointer-events-none transition-colors"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              {saveStatus === "saving" ? (
                <>
                  <motion.span
                    className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                  />
                  Enregistrement...
                </>
              ) : (
                "Enregistrer"
              )}
            </motion.button>

            {saveStatus === "saved" && (
              <motion.span
                className="text-sm text-emerald-600"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                Enregistre avec succes
              </motion.span>
            )}
            {saveStatus === "error" && (
              <motion.span
                className="text-sm text-red-600"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                Erreur lors de la sauvegarde
              </motion.span>
            )}
          </div>
        </form>

        <section className="mt-10 rounded-xl border border-red-200 bg-red-50/50 p-6">
          <h3 className="text-sm font-semibold text-red-700 uppercase tracking-wider mb-3">
            Zone de danger
          </h3>
          <p className="text-sm text-[var(--color-text-secondary)] mb-4">
            Archiver cette organisation la rendra inaccessible. Cette action est irreversible.
          </p>
          <button
            type="button"
            onClick={() => {
              if (!confirm("Voulez-vous vraiment archiver cette organisation ?")) return;
              apiFetch(`/api/v1/organisations/${id}`, { method: "DELETE" }).then(() => {
                window.location.href = "/organisations/orgchart";
              });
            }}
            className="text-sm font-medium px-4 py-2 rounded-lg border border-red-300 text-red-700 hover:bg-red-100 transition-colors"
          >
            Archiver l'organisation
          </button>
        </section>
      </motion.div>
    </div>
  );
}
