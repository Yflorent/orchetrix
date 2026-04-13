import { useState, useEffect, useCallback, useRef } from "react";
import type {
  HeatmapAgent,
  HeatmapCell,
  HeatmapTimeRange,
  PulseDetail,
} from "@orchestrix/ui";
import {
  generateMockAgents,
  generateMockCells,
  generateMockPulses,
} from "./mock-activity-data.js";

interface UseActivityHeatmapResult {
  agents: HeatmapAgent[];
  cells: HeatmapCell[];
  timeRange: HeatmapTimeRange;
  setTimeRange: (range: HeatmapTimeRange) => void;
  selectedCell: { agentId: string; date: string } | null;
  selectCell: (agentId: string, date: string) => void;
  pulseDetails: PulseDetail[];
  pulseDetailsLoading: boolean;
  loading: boolean;
}

function daysForRange(range: HeatmapTimeRange): number {
  switch (range) {
    case "week":
      return 7;
    case "month":
      return 30;
    case "quarter":
      return 90;
  }
  return 30;
}

export function useActivityHeatmap(): UseActivityHeatmapResult {
  const [timeRange, setTimeRange] = useState<HeatmapTimeRange>("month");
  const [agents, setAgents] = useState<HeatmapAgent[]>([]);
  const [cells, setCells] = useState<HeatmapCell[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCell, setSelectedCell] = useState<{
    agentId: string;
    date: string;
  } | null>(null);
  const [pulseDetails, setPulseDetails] = useState<PulseDetail[]>([]);
  const [pulseDetailsLoading, setPulseDetailsLoading] = useState(false);

  const mockAgentsRef = useRef<HeatmapAgent[]>([]);
  const mockCellsRef = useRef<Map<string, HeatmapCell[]>>(new Map());

  useEffect(() => {
    setLoading(true);
    setSelectedCell(null);

    const days = daysForRange(timeRange);

    fetch(`/api/v1/activity/heatmap?range=${timeRange}`)
      .then((res) => res.json() as Promise<{ agents: HeatmapAgent[]; cells: HeatmapCell[] }>)
      .then((data) => {
        setAgents(data.agents);
        setCells(data.cells);
      })
      .catch(() => {
        if (!mockAgentsRef.current.length) {
          mockAgentsRef.current = generateMockAgents();
        }
        const key = timeRange;
        if (!mockCellsRef.current.has(key)) {
          mockCellsRef.current.set(
            key,
            generateMockCells(mockAgentsRef.current, days)
          );
        }
        setAgents(mockAgentsRef.current);
        setCells(mockCellsRef.current.get(key)!);
      })
      .finally(() => setLoading(false));
  }, [timeRange]);

  const selectCell = useCallback(
    (agentId: string, date: string) => {
      if (selectedCell?.agentId === agentId && selectedCell?.date === date) {
        setSelectedCell(null);
        setPulseDetails([]);
        return;
      }

      setSelectedCell({ agentId, date });
      setPulseDetailsLoading(true);

      fetch(`/api/v1/activity/pulses?agentId=${agentId}&date=${date}`)
        .then((res) => res.json() as Promise<{ pulses: PulseDetail[] }>)
        .then((data) => setPulseDetails(data.pulses))
        .catch(() => {
          const count =
            cells.find((c) => c.agentId === agentId && c.date === date)
              ?.count ?? 0;
          setPulseDetails(generateMockPulses(agentId, date, count));
        })
        .finally(() => setPulseDetailsLoading(false));
    },
    [selectedCell, cells]
  );

  return {
    agents,
    cells,
    timeRange,
    setTimeRange,
    selectedCell,
    selectCell,
    pulseDetails,
    pulseDetailsLoading,
    loading,
  };
}
