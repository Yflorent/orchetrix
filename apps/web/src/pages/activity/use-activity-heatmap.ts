import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  HeatmapAgent,
  HeatmapCell,
  HeatmapTimeRange,
  PulseDetail,
} from "@orchestrix/ui";
import { apiFetch } from "../../lib/api.js";
import { useCurrentOrgId } from "../../lib/org-context.js";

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

export function useActivityHeatmap(): UseActivityHeatmapResult {
  const orgId = useCurrentOrgId();
  const [timeRange, setTimeRangeState] = useState<HeatmapTimeRange>("month");
  const [selectedCell, setSelectedCell] = useState<{
    agentId: string;
    date: string;
  } | null>(null);

  const { data, isLoading: loading } = useQuery({
    queryKey: ["activity-heatmap", orgId, timeRange],
    queryFn: () =>
      apiFetch<{ agents: HeatmapAgent[]; cells: HeatmapCell[] }>(
        `/api/v1/organisations/${orgId}/activity/heatmap?range=${timeRange}`,
      ),
  });

  const { data: pulseData, isLoading: pulseDetailsLoading } = useQuery({
    queryKey: ["activity-pulses", orgId, selectedCell?.agentId, selectedCell?.date],
    queryFn: () =>
      apiFetch<{ pulses: PulseDetail[] }>(
        `/api/v1/organisations/${orgId}/activity/pulses?agentId=${selectedCell!.agentId}&date=${selectedCell!.date}`,
      ),
    enabled: !!selectedCell,
  });

  const setTimeRange = useCallback((range: HeatmapTimeRange) => {
    setSelectedCell(null);
    setTimeRangeState(range);
  }, []);

  const selectCell = useCallback(
    (agentId: string, date: string) => {
      if (selectedCell?.agentId === agentId && selectedCell?.date === date) {
        setSelectedCell(null);
        return;
      }
      setSelectedCell({ agentId, date });
    },
    [selectedCell],
  );

  return {
    agents: data?.agents ?? [],
    cells: data?.cells ?? [],
    timeRange,
    setTimeRange,
    selectedCell,
    selectCell,
    pulseDetails: pulseData?.pulses ?? [],
    pulseDetailsLoading,
    loading,
  };
}
