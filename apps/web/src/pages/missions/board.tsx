import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "framer-motion";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import type {
  MissionListItem,
  MissionStatus,
  MissionPriority,
  BoardSwimlane,
} from "@orchestrix/shared";
import { useMissions, useUpdateMissionStatus } from "./use-missions.js";
import { useMissionAgents } from "./use-mission-filters.js";
import { BoardSwimlaneView } from "./components/board-swimlane.js";
import { BoardToolbar } from "./components/board-toolbar.js";
import { MissionCardOverlay } from "./components/mission-card.js";
import { CreateMissionDialog } from "./components/create-mission-dialog.js";

const DEFAULT_VISIBLE: MissionStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
  "blocked",
];

export function MissionBoardPage() {
  const agents = useMissionAgents();
  const [search, setSearch] = useState("");
  const [swimlane, setSwimlane] = useState<BoardSwimlane>("none");
  const [visibleStatuses, setVisibleStatuses] = useState<MissionStatus[]>(DEFAULT_VISIBLE);
  const [filterPriority, setFilterPriority] = useState<MissionPriority[]>([]);
  const [filterAssignee, setFilterAssignee] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);

  const updateStatus = useUpdateMissionStatus();
  const { missions, loading, total, refresh } = useMissions({
    filters: {
      search: search || undefined,
      priority: filterPriority.length > 0 ? filterPriority : undefined,
      assigneeAgentId: filterAssignee || undefined,
    },
    sorts: [{ field: "priority", direction: "asc" }],
  });

  const [localMissions, setLocalMissions] = useState<MissionListItem[]>([]);

  const displayMissions = useMemo(() => {
    if (localMissions.length > 0) return localMissions;
    return missions;
  }, [localMissions, missions]);

  const activeMission = useMemo(
    () => displayMissions.find((m) => m.id === activeId) ?? null,
    [displayMissions, activeId],
  );

  if (localMissions.length === 0 && missions.length > 0) {
    setLocalMissions(missions);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const overId = over.id as string;
    let targetStatus: MissionStatus | null = null;

    if (overId.startsWith("column-")) {
      targetStatus = overId.replace("column-", "") as MissionStatus;
    } else {
      const overMission = localMissions.find((m) => m.id === overId);
      if (overMission) targetStatus = overMission.status;
    }

    if (!targetStatus) return;

    const activeMission = localMissions.find((m) => m.id === active.id);
    if (!activeMission || activeMission.status === targetStatus) return;

    const newStatus = targetStatus;
    setLocalMissions((prev) =>
      prev.map((m) => (m.id === active.id ? { ...m, status: newStatus } : m)),
    );
  }, [localMissions]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);

      if (!over) return;

      const mission = localMissions.find((m) => m.id === active.id);
      if (!mission) return;

      let targetStatus: MissionStatus = mission.status;
      const overId = over.id as string;
      if (overId.startsWith("column-")) {
        targetStatus = overId.replace("column-", "") as MissionStatus;
      } else {
        const overMission = localMissions.find((m) => m.id === overId);
        if (overMission) targetStatus = overMission.status;
      }

      if (targetStatus !== mission.status) {
        setLocalMissions((prev) =>
          prev.map((m) => (m.id === active.id ? { ...m, status: targetStatus } : m)),
        );
        updateStatus.mutate({ id: mission.id, status: targetStatus });
      }
    },
    [localMissions, updateStatus],
  );

  return (
    <div className="min-h-screen bg-[var(--color-bg-secondary)] flex flex-col">
      <header className="h-14 border-b border-[var(--color-border)] bg-[var(--color-bg-primary)] sticky top-0 z-20 flex items-center px-6 gap-3">
        <Link
          to="/"
          className="text-sm text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          &larr; Accueil
        </Link>
        <span className="text-[var(--color-text-tertiary)]">/</span>
        <h1 className="text-base font-semibold tracking-tight text-[var(--color-text-primary)]">
          Board Missions
        </h1>
        <div className="ml-auto flex items-center gap-2">
          <CreateMissionDialog onCreated={() => { setLocalMissions([]); refresh(); }} />
          <button
            onClick={refresh}
            className="p-1.5 rounded-md hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors"
            title="Rafraichir"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </header>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="pt-4 flex-1 flex flex-col min-h-0"
      >
        <BoardToolbar
          search={search}
          onSearchChange={setSearch}
          swimlane={swimlane}
          onSwimlaneChange={setSwimlane}
          visibleStatuses={visibleStatuses}
          onVisibleStatusesChange={setVisibleStatuses}
          filterPriority={filterPriority}
          onFilterPriorityChange={setFilterPriority}
          filterAssignee={filterAssignee}
          onFilterAssigneeChange={setFilterAssignee}
          agents={agents}
          total={total}
        />

        {loading && (
          <div className="flex gap-4 px-4 pb-4 overflow-hidden">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="min-w-[280px] w-[280px] shrink-0 animate-pulse">
                <div className="h-8 bg-[var(--color-bg-tertiary)] rounded mb-2" />
                <div className="space-y-2">
                  {Array.from({ length: 3 }, (_, j) => (
                    <div key={j} className="h-24 bg-[var(--color-bg-tertiary)] rounded-lg" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <div className="flex-1 overflow-y-auto">
              <BoardSwimlaneView
                missions={displayMissions}
                swimlane={swimlane}
                visibleStatuses={visibleStatuses}
              />
            </div>

            <DragOverlay dropAnimation={null}>
              {activeMission && <MissionCardOverlay mission={activeMission} />}
            </DragOverlay>
          </DndContext>
        )}
      </motion.div>
    </div>
  );
}
