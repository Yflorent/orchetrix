import { useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useOrgStore } from "../../lib/org-context.js";
import { motion, AnimatePresence } from "framer-motion";
import { ORGANISATION_TEMPLATES } from "@orchestrix/shared";
import { TemplateCard } from "./components/template-card.js";
import { OrgChartPreview } from "./components/org-chart-preview.js";
import {
  OrganisationForm,
  type OrganisationFormData,
} from "./components/organisation-form.js";

export function CreateOrganisationPage() {
  const navigate = useNavigate();
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTemplate = useMemo(
    () => ORGANISATION_TEMPLATES.find((t) => t.id === selectedTemplateId),
    [selectedTemplateId],
  );

  const handleSelectTemplate = useCallback((id: string) => {
    setSelectedTemplateId(id);
    setError(null);
  }, []);

  const setCurrentOrgId = useOrgStore((s) => s.setCurrentOrgId);

  const handleSubmit = useCallback(async (data: OrganisationFormData) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/organisations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          body?.message ?? `Erreur ${String(res.status)}`,
        );
      }
      const created = (await res.json().catch(() => null)) as { id?: string } | null;
      if (created?.id) {
        setCurrentOrgId(created.id);
      }
      navigate("/dashboard");
      return;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setSubmitting(false);
    }
  }, []);

  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8">
      <motion.div
        className="max-w-4xl mx-auto"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-[var(--color-text-primary)] tracking-tight">
            Creer une organisation
          </h1>
          <p className="mt-2 text-[var(--color-text-secondary)]">
            Choisissez un template pour demarrer, puis personnalisez votre
            organisation.
          </p>
        </div>

        <section className="mb-10">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
            1. Choisir un template
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {ORGANISATION_TEMPLATES.map((template, index) => (
              <TemplateCard
                key={template.id}
                template={template}
                selected={selectedTemplateId === template.id}
                onSelect={handleSelectTemplate}
                index={index}
              />
            ))}
          </div>
        </section>

        <AnimatePresence>
          {selectedTemplate && (
            <motion.section
              key="preview"
              className="mb-10"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                Apercu de l&apos;organigramme
              </h2>
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 overflow-hidden">
                <OrgChartPreview
                  root={selectedTemplate.orgChart}
                  color={selectedTemplate.color}
                />
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        <section>
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
            2. Configurer l&apos;organisation
          </h2>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            {error && (
              <motion.div
                className="mb-4 p-3 rounded-lg text-sm"
                style={{
                  backgroundColor: "var(--color-bg-tertiary)",
                  color: "#dc2626",
                }}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {error}
              </motion.div>
            )}
            {!selectedTemplate && (
              <p className="text-sm text-[var(--color-text-tertiary)] mb-4">
                Veuillez d&apos;abord choisir un template ci-dessus.
              </p>
            )}
            <OrganisationForm
              templateId={selectedTemplate?.id ?? ""}
              onSubmit={handleSubmit}
              submitting={submitting}
              disabled={!selectedTemplate}
            />
          </div>
        </section>
      </motion.div>
    </div>
  );
}
