import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api.js";
import type {
  SimulationData,
  SimulationStatus,
  PlaybackMode,
  LogLevel,
} from "./types.js";

export interface SimulationFilters {
  agentId: string | null;
  logLevel: LogLevel | null;
  missionIdentifier: string | null;
  search: string;
}

export function useSimulationConsole() {
  const { data = null, isLoading: loading } = useQuery({
    queryKey: ["simulation-latest"],
    queryFn: () => apiFetch<SimulationData>("/api/v1/simulation/latest"),
  });

  const [playback, setPlayback] = useState<PlaybackMode>("pause");
  const [visibleStep, setVisibleStep] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [filters, setFilters] = useState<SimulationFilters>({
    agentId: null,
    logLevel: null,
    missionIdentifier: null,
    search: "",
  });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalSteps = data?.timeline.length ?? 0;

  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (playback === "play" && visibleStep < totalSteps) {
      intervalRef.current = setInterval(() => {
        setVisibleStep((prev) => {
          if (prev >= totalSteps - 1) {
            setPlayback("pause");
            return totalSteps;
          }
          return prev + 1;
        });
      }, 1500 / speed);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [playback, speed, totalSteps, visibleStep]);

  const play = useCallback(() => {
    if (visibleStep >= totalSteps) setVisibleStep(0);
    setPlayback("play");
  }, [visibleStep, totalSteps]);

  const pause = useCallback(() => setPlayback("pause"), []);

  const step = useCallback(() => {
    setPlayback("pause");
    setVisibleStep((prev) => Math.min(prev + 1, totalSteps));
  }, [totalSteps]);

  const stepBack = useCallback(() => {
    setPlayback("pause");
    setVisibleStep((prev) => Math.max(prev - 1, 0));
  }, []);

  const reset = useCallback(() => {
    setPlayback("pause");
    setVisibleStep(0);
  }, []);

  const jumpTo = useCallback((stepIndex: number) => {
    setPlayback("pause");
    setVisibleStep(Math.max(0, Math.min(stepIndex, totalSteps)));
  }, [totalSteps]);

  const launchDryRun = useCallback(() => {
    setVisibleStep(0);
    setPlayback("play");
  }, []);

  const visibleTimeline = useMemo(() => {
    if (!data) return [];
    return data.timeline.slice(0, visibleStep);
  }, [data, visibleStep]);

  const filteredLogs = useMemo(() => {
    if (!data) return [];
    let logs = data.logs.slice(0, Math.min(visibleStep + 1, data.logs.length));
    if (filters.agentId) {
      logs = logs.filter((l) => l.agentId === filters.agentId);
    }
    if (filters.logLevel) {
      logs = logs.filter((l) => l.level === filters.logLevel);
    }
    if (filters.missionIdentifier) {
      logs = logs.filter((l) => l.missionIdentifier === filters.missionIdentifier);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      logs = logs.filter((l) => l.message.toLowerCase().includes(q));
    }
    return logs;
  }, [data, visibleStep, filters]);

  const currentSnapshot = useMemo(() => {
    if (!data) return null;
    if (visibleStep === 0) return data.snapshot.before;
    if (visibleStep >= totalSteps) return data.snapshot.after;
    const ratio = visibleStep / totalSteps;
    const missions = data.snapshot.before.missions.map((m, i) => {
      const after = data.snapshot.after.missions[i];
      if (!after) return m;
      return ratio > (i + 1) / data.snapshot.before.missions.length ? after : m;
    });
    const agents = data.snapshot.before.agents.map((a, i) => {
      const after = data.snapshot.after.agents[i];
      if (!after) return a;
      return ratio > (i + 1) / data.snapshot.before.agents.length ? after : a;
    });
    return { missions, agents };
  }, [data, visibleStep, totalSteps]);

  const updateFilter = useCallback(<K extends keyof SimulationFilters>(key: K, value: SimulationFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ agentId: null, logLevel: null, missionIdentifier: null, search: "" });
  }, []);

  const simulationStatus: SimulationStatus = useMemo(() => {
    if (!data) return "idle";
    if (playback === "play") return "running";
    if (visibleStep >= totalSteps && totalSteps > 0) return "completed";
    if (visibleStep > 0) return "paused";
    return "idle";
  }, [data, playback, visibleStep, totalSteps]);

  return {
    data,
    loading,
    playback,
    visibleStep,
    totalSteps,
    speed,
    setSpeed,
    simulationStatus,
    visibleTimeline,
    filteredLogs,
    currentSnapshot,
    filters,
    updateFilter,
    resetFilters,
    play,
    pause,
    step,
    stepBack,
    reset,
    jumpTo,
    launchDryRun,
  };
}
