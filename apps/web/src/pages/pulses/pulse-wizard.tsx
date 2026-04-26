import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, fadeIn } from "@orchestrix/ui";
import type { PulseTrigger } from "@orchestrix/shared";
import { useAgentOptions, useTriggerPulse, PULSE_TRIGGER_LABELS } from "./use-pulses.js";

type WizardStep = 1 | 2 | 3;

const TRIGGER_OPTIONS: { value: PulseTrigger; description: string; icon: React.ReactNode }[] = [
  {
    value: "manual",
    description: "Déclencher manuellement maintenant",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zM12 2.25V4.5m5.834.166l-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243l-1.59-1.59" />
      </svg>
    ),
  },
  {
    value: "schedule",
    description: "Exécution planifiée (cron)",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    value: "event",
    description: "Déclenché par un événement système",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
  },
  {
    value: "webhook",
    description: "Appel HTTP externe entrant",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.86-3.01a4.5 4.5 0 00-1.242-7.244l-4.5-4.5a4.5 4.5 0 00-6.364 6.364L4.343 8.88" />
      </svg>
    ),
  },
];

function StepIndicator({ current }: { current: WizardStep }) {
  const steps = [
    { num: 1 as const, label: "Agent" },
    { num: 2 as const, label: "Déclencheur" },
    { num: 3 as const, label: "Confirmation" },
  ];

  return (
    <div className="flex items-center gap-2 mb-8">
      {steps.map((step, i) => (
        <div key={step.num} className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
            current === step.num
              ? "bg-primary-600 text-white"
              : current > step.num
                ? "bg-[var(--color-info-bg)] text-[var(--color-border-focus)]"
                : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-tertiary)]"
          }`}>
            {current > step.num ? (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 7l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              step.num
            )}
          </div>
          <span className={`text-sm ${current >= step.num ? "text-[var(--color-text-primary)] font-medium" : "text-[var(--color-text-tertiary)]"}`}>
            {step.label}
          </span>
          {i < steps.length - 1 && (
            <div className={`w-12 h-px ${current > step.num ? "bg-primary-300" : "bg-[var(--color-border)]"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

export function PulseWizardPage() {
  const navigate = useNavigate();
  const agents = useAgentOptions();
  const triggerPulse = useTriggerPulse();

  const [step, setStep] = useState<WizardStep>(1);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [selectedTrigger, setSelectedTrigger] = useState<PulseTrigger>("manual");
  const [prompt, setPrompt] = useState("");
  const [dryRun, setDryRun] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAgent = agents.find((a) => a.id === selectedAgentId);

  const canProceed = step === 1 ? !!selectedAgentId : step === 2 ? !!selectedTrigger : true;

  const handleNext = useCallback(() => {
    if (step < 3) setStep((s) => (s + 1) as WizardStep);
  }, [step]);

  const handleBack = useCallback(() => {
    if (step > 1) setStep((s) => (s - 1) as WizardStep);
  }, [step]);

  const handleSubmit = useCallback(async () => {
    if (!selectedAgentId) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await triggerPulse.mutateAsync({
        agentId: selectedAgentId,
        trigger: selectedTrigger,
        prompt: prompt.trim() || undefined,
        dryRun,
      });
      navigate(`/pulses/${result.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la création");
      setSubmitting(false);
    }
  }, [selectedAgentId, selectedTrigger, prompt, dryRun, triggerPulse, navigate]);

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[700px] mx-auto px-6 py-8">
        <div className="flex items-center gap-2 mb-6">
          <button
            onClick={() => navigate("/pulses")}
            className="flex items-center gap-1 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Pulses
          </button>
          <span className="text-[var(--color-text-tertiary)]">/</span>
          <span className="text-sm text-[var(--color-text-secondary)]">Nouvelle</span>
        </div>

        <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight mb-2">Nouvelle Pulse</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          Configurez et lancez une nouvelle exécution d'agent.
        </p>

        <StepIndicator current={step} />

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div key="step1" {...fadeIn}>
              <Card>
                <CardContent className="p-4">
                  <h2 className="text-sm font-medium text-[var(--color-text-primary)] mb-4">
                    Choisir un agent
                  </h2>
                  {agents.length === 0 ? (
                    <div className="py-8 text-center text-sm text-[var(--color-text-tertiary)]">
                      Aucun agent disponible
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {agents.map((agent) => (
                        <button
                          key={agent.id}
                          onClick={() => setSelectedAgentId(agent.id)}
                          className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors cursor-pointer text-left ${
                            selectedAgentId === agent.id
                              ? "border-[var(--color-border-focus)] bg-[var(--color-info-bg)] ring-1 ring-[var(--color-border-focus)]/30"
                              : "border-[var(--color-border)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)]"
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-[var(--color-info-bg)] text-[var(--color-border-focus)] text-sm font-bold flex items-center justify-center shrink-0">
                            {agent.name.charAt(0)}
                          </div>
                          <span className="font-medium text-[var(--color-text-primary)]">{agent.name}</span>
                          {selectedAgentId === agent.id && (
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="ml-auto text-[var(--color-border-focus)]">
                              <path d="M4 8l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="step2" {...fadeIn}>
              <Card>
                <CardContent className="p-4">
                  <h2 className="text-sm font-medium text-[var(--color-text-primary)] mb-4">
                    Type de déclencheur
                  </h2>
                  <div className="space-y-2">
                    {TRIGGER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedTrigger(opt.value)}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors cursor-pointer text-left ${
                          selectedTrigger === opt.value
                            ? "border-[var(--color-border-focus)] bg-[var(--color-info-bg)] ring-1 ring-[var(--color-border-focus)]/30"
                            : "border-[var(--color-border)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)]"
                        }`}
                      >
                        <div className={`shrink-0 ${selectedTrigger === opt.value ? "text-[var(--color-border-focus)]" : "text-[var(--color-text-tertiary)]"}`}>
                          {opt.icon}
                        </div>
                        <div>
                          <span className="font-medium text-[var(--color-text-primary)]">
                            {PULSE_TRIGGER_LABELS[opt.value]}
                          </span>
                          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                            {opt.description}
                          </p>
                        </div>
                        {selectedTrigger === opt.value && (
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="ml-auto text-[var(--color-border-focus)] shrink-0">
                            <path d="M4 8l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div key="step3" {...fadeIn}>
              <Card>
                <CardContent className="p-4">
                  <h2 className="text-sm font-medium text-[var(--color-text-primary)] mb-4">
                    Confirmer et lancer
                  </h2>

                  <div className="space-y-3 mb-6">
                    <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                      <span className="text-sm text-[var(--color-text-tertiary)]">Agent</span>
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">
                        {selectedAgent?.name ?? "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)]">
                      <span className="text-sm text-[var(--color-text-tertiary)]">Déclencheur</span>
                      <Badge variant="info">{PULSE_TRIGGER_LABELS[selectedTrigger]}</Badge>
                    </div>
                    <div className="py-2 border-b border-[var(--color-border)]">
                      <label className="block text-sm text-[var(--color-text-tertiary)] mb-1.5">
                        Tâche à exécuter
                      </label>
                      <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Décris ce que l'agent doit faire (ex: résume les 10 derniers commits, analyse les logs d'erreur...). Laisse vide si la pulse est rattachée à une mission."
                        rows={4}
                        className="w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-border-focus)]"
                      />
                      <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
                        Sans tâche ni mission, l&apos;agent n&apos;a rien à faire et
                        consomme des tokens pour rien.
                      </p>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <div>
                        <span className="text-sm text-[var(--color-text-tertiary)]">Dry Run</span>
                        <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                          Simuler l'exécution sans effets réels
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dryRun}
                          onChange={(e) => setDryRun(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-[var(--color-bg-tertiary)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary-600" />
                      </label>
                    </div>
                  </div>

                  {error && (
                    <div className="mb-4 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-sm text-[var(--color-danger)]">
                      {error}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center justify-between mt-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={step === 1 ? () => navigate("/pulses") : handleBack}
          >
            {step === 1 ? "Annuler" : "Retour"}
          </Button>
          {step < 3 ? (
            <Button variant="primary" size="sm" onClick={handleNext} disabled={!canProceed}>
              Suivant
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={handleSubmit} disabled={submitting || !canProceed}>
              {submitting ? "Lancement..." : dryRun ? "Lancer (Dry Run)" : "Lancer la Pulse"}
            </Button>
          )}
        </div>
      </motion.div>
    </TooltipProvider>
  );
}
