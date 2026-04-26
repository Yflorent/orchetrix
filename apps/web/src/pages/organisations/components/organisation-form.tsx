import { useState, useCallback } from "react";
import { motion } from "framer-motion";

interface OrganisationFormProps {
  templateId: string;
  onSubmit: (data: OrganisationFormData) => void;
  submitting: boolean;
  disabled?: boolean;
}

export interface OrganisationFormData {
  name: string;
  slug: string;
  template: string;
  workspacePath?: string;
  repoUrl?: string;
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function OrganisationForm({
  templateId,
  onSubmit,
  submitting,
  disabled = false,
}: OrganisationFormProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [workspacePath, setWorkspacePath] = useState("");
  const [repoUrl, setRepoUrl] = useState("");

  const handleNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newName = e.target.value;
      setName(newName);
      if (!slugManuallyEdited) {
        setSlug(toSlug(newName));
      }
    },
    [slugManuallyEdited],
  );

  const handleSlugChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSlugManuallyEdited(true);
      setSlug(toSlug(e.target.value));
    },
    [],
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!name.trim() || !slug.trim()) return;
      const data: OrganisationFormData = {
        name: name.trim(),
        slug: slug.trim(),
        template: templateId,
      };
      if (workspacePath.trim()) data.workspacePath = workspacePath.trim();
      if (repoUrl.trim()) data.repoUrl = repoUrl.trim();
      onSubmit(data);
    },
    [name, slug, templateId, workspacePath, repoUrl, onSubmit],
  );

  const isValid = !disabled && name.trim().length > 0 && slug.trim().length > 0;

  return (
    <motion.form
      onSubmit={handleSubmit}
      className="flex flex-col gap-5"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.1 }}
    >
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="org-name"
          className="text-sm font-medium text-[var(--color-text-primary)]"
        >
          Nom de l&apos;organisation
        </label>
        <input
          id="org-name"
          type="text"
          value={name}
          onChange={handleNameChange}
          placeholder="Mon Organisation"
          required
          minLength={1}
          maxLength={255}
          disabled={disabled}
          className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] shadow-xs transition-colors placeholder:text-[var(--color-text-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)] disabled:opacity-50"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="org-slug"
          className="text-sm font-medium text-[var(--color-text-primary)]"
        >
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
            onChange={handleSlugChange}
            placeholder="mon-organisation"
            required
            minLength={1}
            maxLength={63}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            disabled={disabled}
            className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] font-mono shadow-xs transition-colors placeholder:text-[var(--color-text-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)] disabled:opacity-50"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="org-workspace-path"
          className="text-sm font-medium text-[var(--color-text-primary)]"
        >
          Dossier local{" "}
          <span className="text-[var(--color-text-tertiary)] font-normal">(optionnel)</span>
        </label>
        <input
          id="org-workspace-path"
          type="text"
          value={workspacePath}
          onChange={(e) => setWorkspacePath(e.target.value)}
          placeholder="/chemin/vers/le/projet"
          disabled={disabled}
          className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] font-mono shadow-xs transition-colors placeholder:text-[var(--color-text-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)] disabled:opacity-50"
        />
        <p className="text-xs text-[var(--color-text-tertiary)]">
          Chemin vers le dossier de travail local des agents.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="org-repo-url"
          className="text-sm font-medium text-[var(--color-text-primary)]"
        >
          Depot GitHub{" "}
          <span className="text-[var(--color-text-tertiary)] font-normal">(optionnel)</span>
        </label>
        <input
          id="org-repo-url"
          type="url"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
          placeholder="https://github.com/org/repo"
          disabled={disabled}
          className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-sm text-[var(--color-text-primary)] font-mono shadow-xs transition-colors placeholder:text-[var(--color-text-tertiary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] hover:border-[var(--color-border-hover)] disabled:opacity-50"
        />
        <p className="text-xs text-[var(--color-text-tertiary)]">
          URL du depot distant pour le workspace.
        </p>
      </div>

      <motion.button
        type="submit"
        disabled={!isValid || submitting}
        className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium h-11 px-6 text-sm text-white disabled:opacity-50 disabled:pointer-events-none transition-colors mt-2 ${isValid && !submitting ? "bg-primary-600 hover:bg-primary-700" : "bg-gray-400"}`}
        whileHover={isValid && !submitting ? { scale: 1.02 } : {}}
        whileTap={isValid && !submitting ? { scale: 0.98 } : {}}
      >
        {submitting ? (
          <>
            <motion.span
              className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
            />
            Creation en cours...
          </>
        ) : (
          "Creer l'organisation"
        )}
      </motion.button>
    </motion.form>
  );
}
