import { useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
  Input,
  Textarea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@orchestrix/ui";
import { MISSION_PRIORITY_LABELS, type MissionPriority } from "@orchestrix/shared";
import { useCreateMission, type CreateMissionPayload } from "../use-missions.js";
import { useMissionAgents } from "../use-mission-filters.js";

const PRIORITIES = Object.entries(MISSION_PRIORITY_LABELS) as [MissionPriority, string][];

function emptyForm(): CreateMissionPayload {
  return { title: "", description: "", priority: "medium", assigneeAgentId: undefined, dueDate: undefined };
}

export function CreateMissionDialog({ onCreated }: { onCreated?: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateMissionPayload>(emptyForm);
  const agents = useMissionAgents();
  const { mutateAsync: create, isPending } = useCreateMission();

  const canSubmit = form.title.trim().length > 0 && !isPending;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    const payload: CreateMissionPayload = {
      ...form,
      title: form.title.trim(),
      description: form.description?.trim() || undefined,
      assigneeAgentId: form.assigneeAgentId || undefined,
      dueDate: form.dueDate || undefined,
    };

    await create(payload);
    setForm(emptyForm());
    setOpen(false);
    onCreated?.();
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setForm(emptyForm()); }}>
      <DialogTrigger asChild>
        <Button variant="primary" size="sm">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="mr-1.5">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          Nouvelle mission
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Nouvelle mission</DialogTitle>
            <DialogDescription>Créer une nouvelle mission dans le board.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Titre
              </label>
              <Input
                placeholder="Titre de la mission..."
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                autoFocus
                required
                maxLength={500}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Description
              </label>
              <Textarea
                placeholder="Description (optionnel)..."
                value={form.description ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                  Priorité
                </label>
                <Select
                  value={form.priority ?? "medium"}
                  onValueChange={(v) => setForm((f) => ({ ...f, priority: v as MissionPriority }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                  Assigné
                </label>
                <Select
                  value={form.assigneeAgentId ?? "__none__"}
                  onValueChange={(v) => setForm((f) => ({ ...f, assigneeAgentId: v === "__none__" ? undefined : v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Non assigné" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Non assigné</SelectItem>
                    {agents.map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Échéance
              </label>
              <Input
                type="date"
                value={form.dueDate ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value || undefined }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!canSubmit}>
              {isPending ? "Création..." : "Créer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
