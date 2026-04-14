import { useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router";
import { MissionDependencyGraph, type GraphMission } from "@orchestrix/ui/mission-dependency-graph";
import type { MissionStatus, MissionPriority, DependencyType } from "@orchestrix/shared";

const agents = [
  { id: "a1", name: "Claude Dev", icon: null },
  { id: "a2", name: "Sophie QA", icon: null },
  { id: "a3", name: "Alex Design", icon: null },
  { id: "a4", name: "Karim Backend", icon: null },
  { id: "a5", name: "Nina Ops", icon: null },
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] as T;
}

function generateMockGraphMissions(): GraphMission[] {
  const priorities: MissionPriority[] = ["critical", "high", "medium", "low"];

  const missionDefs: { id: string; identifier: string; title: string; status: MissionStatus; deps: string[] }[] = [
    { id: "m1", identifier: "ORC-001", title: "Configurer l'infrastructure cloud", status: "done", deps: [] },
    { id: "m2", identifier: "ORC-002", title: "Definir le schema de base de donnees", status: "done", deps: [] },
    { id: "m3", identifier: "ORC-003", title: "Creer le systeme d'authentification", status: "done", deps: ["m1"] },
    { id: "m4", identifier: "ORC-004", title: "Implementer l'API REST de base", status: "in_progress", deps: ["m2", "m3"] },
    { id: "m5", identifier: "ORC-005", title: "Concevoir le design system UI", status: "done", deps: [] },
    { id: "m6", identifier: "ORC-006", title: "Creer les composants de base", status: "in_progress", deps: ["m5"] },
    { id: "m7", identifier: "ORC-007", title: "Implementer le tableau de bord", status: "todo", deps: ["m4", "m6"] },
    { id: "m8", identifier: "ORC-008", title: "Ajouter le systeme de notifications", status: "todo", deps: ["m4"] },
    { id: "m9", identifier: "ORC-009", title: "Creer le module de rapports", status: "blocked", deps: ["m4"] },
    { id: "m10", identifier: "ORC-010", title: "Tests d'integration E2E", status: "todo", deps: ["m7", "m8"] },
    { id: "m11", identifier: "ORC-011", title: "Optimisation des performances", status: "backlog", deps: ["m7"] },
    { id: "m12", identifier: "ORC-012", title: "Configuration CI/CD pipeline", status: "in_progress", deps: ["m1"] },
    { id: "m13", identifier: "ORC-013", title: "Deploiement staging", status: "todo", deps: ["m10", "m12"] },
    { id: "m14", identifier: "ORC-014", title: "Revue de securite", status: "backlog", deps: ["m3", "m4"] },
    { id: "m15", identifier: "ORC-015", title: "Documentation API", status: "todo", deps: ["m4"] },
    { id: "m16", identifier: "ORC-016", title: "Migration donnees legacy", status: "in_progress", deps: ["m2"] },
    { id: "m17", identifier: "ORC-017", title: "Importer les utilisateurs existants", status: "blocked", deps: ["m16", "m3"] },
    { id: "m18", identifier: "ORC-018", title: "Systeme de cache Redis", status: "todo", deps: ["m4"] },
    { id: "m19", identifier: "ORC-019", title: "Monitoring et alertes", status: "backlog", deps: ["m12", "m1"] },
    { id: "m20", identifier: "ORC-020", title: "Deploiement production", status: "backlog", deps: ["m13", "m14", "m19"] },
    { id: "m21", identifier: "ORC-021", title: "Recherche full-text", status: "todo", deps: ["m2", "m18"] },
    { id: "m22", identifier: "ORC-022", title: "Export CSV/PDF", status: "backlog", deps: ["m9"] },
    { id: "m23", identifier: "ORC-023", title: "Gestion des permissions RBAC", status: "in_review", deps: ["m3"] },
    { id: "m24", identifier: "ORC-024", title: "Interface administration", status: "todo", deps: ["m23", "m6"] },
    { id: "m25", identifier: "ORC-025", title: "Webhooks sortants", status: "backlog", deps: ["m4", "m8"] },
    { id: "m26", identifier: "ORC-026", title: "Multi-tenant isolation", status: "todo", deps: ["m3", "m2"] },
    { id: "m27", identifier: "ORC-027", title: "Load testing", status: "backlog", deps: ["m13", "m18"] },
    { id: "m28", identifier: "ORC-028", title: "Backup automatique", status: "todo", deps: ["m2", "m1"] },
    { id: "m29", identifier: "ORC-029", title: "Internationalisation i18n", status: "backlog", deps: ["m6"] },
    { id: "m30", identifier: "ORC-030", title: "Formation equipe et documentation", status: "backlog", deps: ["m15", "m20"] },
  ];

  const depTypes: DependencyType[] = ["finish_to_start", "start_to_start", "finish_to_finish"];

  return missionDefs.map((def) => ({
    id: def.id,
    identifier: def.identifier,
    title: def.title,
    status: def.status,
    priority: pick(priorities),
    assigneeAgent: Math.random() > 0.15 ? pick(agents) : null,
    parentId: null,
    dependencies: def.deps.map((depId) => ({
      id: crypto.randomUUID(),
      missionId: def.id,
      dependsOnId: depId,
      type: def.deps.indexOf(depId) === 0 ? "finish_to_start" as DependencyType : pick(depTypes),
    })),
  }));
}

const STATUS_FILTER_OPTIONS: { value: MissionStatus; label: string; color: string }[] = [
  { value: "backlog", label: "Backlog", color: "#9ca3af" },
  { value: "todo", label: "A faire", color: "#3b82f6" },
  { value: "in_progress", label: "En cours", color: "#eab308" },
  { value: "in_review", label: "En revue", color: "#22c55e" },
  { value: "done", label: "Termine", color: "#10b981" },
  { value: "blocked", label: "Bloque", color: "#ef4444" },
];

export function DependencyGraphPage() {
  const navigate = useNavigate();
  const [missions] = useState(() => generateMockGraphMissions());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<Set<MissionStatus>>(new Set());

  const filteredMissions = useMemo(() => {
    if (statusFilter.size === 0) return missions;
    return missions.filter((m) => statusFilter.has(m.status));
  }, [missions, statusFilter]);

  const toggleStatus = useCallback((status: MissionStatus) => {
    setStatusFilter((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }, []);

  const selectedMission = useMemo(
    () => missions.find((m) => m.id === selectedId) ?? null,
    [missions, selectedId],
  );

  const handleMissionClick = useCallback(
    (_mission: GraphMission) => {},
    [],
  );

  return (
    <div className="flex flex-col h-screen bg-[var(--color-bg-primary)]">
      <div className="border-b border-[var(--color-border)] px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-semibold text-[var(--color-text-primary)]">
            Graphe de dependances
          </h1>
          <div className="flex items-center gap-1.5">
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => toggleStatus(opt.value)}
                className="px-2 py-1 text-[11px] font-medium rounded-md border transition-all"
                style={{
                  borderColor: statusFilter.has(opt.value) ? opt.color : "var(--color-border)",
                  backgroundColor: statusFilter.has(opt.value) ? opt.color + "15" : "transparent",
                  color: statusFilter.has(opt.value) ? opt.color : "var(--color-text-tertiary)",
                }}
              >
                {opt.label}
              </button>
            ))}
            {statusFilter.size > 0 && (
              <button
                onClick={() => setStatusFilter(new Set())}
                className="px-2 py-1 text-[11px] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
              >
                Reinitialiser
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[var(--color-text-tertiary)]">
            {filteredMissions.length} missions
          </span>
          <div className="flex gap-1 border border-[var(--color-border)] rounded-lg overflow-hidden">
            <button
              onClick={() => navigate("/missions/list")}
              className="px-3 py-1.5 text-xs text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
            >
              Liste
            </button>
            <button
              onClick={() => navigate("/missions/board")}
              className="px-3 py-1.5 text-xs text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
            >
              Board
            </button>
            <button
              onClick={() => navigate("/missions/timeline")}
              className="px-3 py-1.5 text-xs text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-secondary)] transition-colors"
            >
              Timeline
            </button>
            <button className="px-3 py-1.5 text-xs bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] font-medium">
              Graphe
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1">
          <MissionDependencyGraph
            missions={filteredMissions}
            selectedMissionId={selectedId}
            onSelectionChange={setSelectedId}
            onMissionClick={handleMissionClick}
            className="h-full"
          />
        </div>

        {selectedMission && (
          <div className="w-72 border-l border-[var(--color-border)] bg-[var(--color-bg-primary)] p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-[var(--color-text-tertiary)] uppercase tracking-wider">
                {selectedMission.identifier}
              </span>
              <button
                onClick={() => setSelectedId(null)}
                className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] text-sm"
              >
                &times;
              </button>
            </div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-3">
              {selectedMission.title}
            </h3>
            <div className="space-y-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                  Statut
                </span>
                <p className="text-xs text-[var(--color-text-primary)] mt-0.5 capitalize">
                  {selectedMission.status.replace("_", " ")}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                  Priorite
                </span>
                <p className="text-xs text-[var(--color-text-primary)] mt-0.5 capitalize">
                  {selectedMission.priority}
                </p>
              </div>
              {selectedMission.assigneeAgent && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                    Assignee
                  </span>
                  <p className="text-xs text-[var(--color-text-primary)] mt-0.5">
                    {selectedMission.assigneeAgent.name}
                  </p>
                </div>
              )}
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-tertiary)] font-medium">
                  Dependances ({selectedMission.dependencies.length})
                </span>
                {selectedMission.dependencies.length > 0 ? (
                  <ul className="mt-1 space-y-1">
                    {selectedMission.dependencies.map((dep: GraphMission["dependencies"][number]) => {
                      const source = missions.find((m) => m.id === dep.dependsOnId);
                      return (
                        <li key={dep.id} className="text-xs text-[var(--color-text-secondary)]">
                          <span className="font-medium">{source?.identifier ?? "?"}</span>
                          {" "}&rarr;{" "}
                          <span className="text-[10px] text-[var(--color-text-tertiary)]">
                            ({dep.type.replace(/_/g, " ")})
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">Aucune</p>
                )}
              </div>
              <button
                onClick={() => navigate(`/missions/${selectedMission.id}`)}
                className="w-full mt-2 px-3 py-2 text-xs font-medium text-white bg-indigo-500 rounded-lg hover:bg-indigo-600 transition-colors"
              >
                Voir le detail
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
