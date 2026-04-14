import type { Node, Edge } from "@xyflow/react";
import type { GraphMission, MissionNodeData, DependencyEdgeData } from "./types.js";

const NODE_WIDTH = 240;
const NODE_HEIGHT = 90;
const H_GAP = 60;
const V_GAP = 100;

interface LayerNode {
  id: string;
  layer: number;
  order: number;
}

function topologicalSort(missions: GraphMission[]): LayerNode[] {
  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const m of missions) {
    inDegree.set(m.id, 0);
    adjacency.set(m.id, []);
  }

  for (const m of missions) {
    for (const dep of m.dependencies) {
      if (missionMap.has(dep.dependsOnId)) {
        adjacency.get(dep.dependsOnId)!.push(m.id);
        inDegree.set(m.id, (inDegree.get(m.id) ?? 0) + 1);
      }
    }
  }

  const layers: string[][] = [];
  const visited = new Set<string>();
  const remaining = new Set(missions.map((m) => m.id));

  while (remaining.size > 0) {
    const layer: string[] = [];
    for (const id of remaining) {
      if ((inDegree.get(id) ?? 0) === 0 && !visited.has(id)) {
        layer.push(id);
      }
    }

    if (layer.length === 0) {
      for (const id of remaining) {
        if (!visited.has(id)) layer.push(id);
      }
    }

    for (const id of layer) {
      visited.add(id);
      remaining.delete(id);
      for (const target of adjacency.get(id) ?? []) {
        inDegree.set(target, (inDegree.get(target) ?? 0) - 1);
      }
    }

    layers.push(layer);
  }

  const result: LayerNode[] = [];
  for (let layer = 0; layer < layers.length; layer++) {
    const ids = layers[layer]!;
    for (let order = 0; order < ids.length; order++) {
      result.push({ id: ids[order]!, layer, order });
    }
  }

  return result;
}

export function layoutMissions(
  missions: GraphMission[],
): { nodes: Node[]; edges: Edge[] } {
  if (missions.length === 0) return { nodes: [], edges: [] };

  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const sorted = topologicalSort(missions);
  const layerWidths = new Map<number, number>();

  for (const node of sorted) {
    const current = layerWidths.get(node.layer) ?? 0;
    layerWidths.set(node.layer, Math.max(current, node.order + 1));
  }

  const nodes: Node[] = sorted.map((ln) => {
    const mission = missionMap.get(ln.id)!;
    const layerWidth = layerWidths.get(ln.layer) ?? 1;
    const totalWidth = layerWidth * (NODE_WIDTH + H_GAP) - H_GAP;
    const startX = -totalWidth / 2;

    return {
      id: mission.id,
      type: "missionNode",
      position: {
        x: startX + ln.order * (NODE_WIDTH + H_GAP),
        y: ln.layer * (NODE_HEIGHT + V_GAP),
      },
      data: {
        mission,
        highlighted: false,
        selected: false,
        dimmed: false,
        onPath: false,
      } satisfies MissionNodeData,
    };
  });

  const edges: Edge[] = missions.flatMap((m) =>
    m.dependencies
      .filter((dep) => missionMap.has(dep.dependsOnId))
      .map((dep) => ({
        id: `${dep.dependsOnId}->${m.id}`,
        source: dep.dependsOnId,
        target: m.id,
        type: "dependencyEdge",
        data: {
          dependencyType: dep.type,
          highlighted: false,
          dimmed: false,
          critical: false,
        } satisfies DependencyEdgeData,
      })),
  );

  return { nodes, edges };
}

export function getConnectedPath(
  missionId: string,
  missions: GraphMission[],
): Set<string> {
  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const path = new Set<string>();

  function walkUp(id: string) {
    if (path.has(id)) return;
    path.add(id);
    const mission = missionMap.get(id);
    if (!mission) return;
    for (const dep of mission.dependencies) {
      if (missionMap.has(dep.dependsOnId)) walkUp(dep.dependsOnId);
    }
  }

  function walkDown(id: string) {
    if (path.has(id)) return;
    path.add(id);
    for (const m of missions) {
      for (const dep of m.dependencies) {
        if (dep.dependsOnId === id) walkDown(m.id);
      }
    }
  }

  walkUp(missionId);
  path.delete(missionId);
  walkDown(missionId);
  path.add(missionId);
  return path;
}

export function getPathEdges(
  connectedPath: Set<string>,
  missions: GraphMission[],
): Set<string> {
  const edgeIds = new Set<string>();
  for (const m of missions) {
    if (!connectedPath.has(m.id)) continue;
    for (const dep of m.dependencies) {
      if (connectedPath.has(dep.dependsOnId)) {
        edgeIds.add(`${dep.dependsOnId}->${m.id}`);
      }
    }
  }
  return edgeIds;
}

export function computeCriticalEdges(missions: GraphMission[]): Set<string> {
  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const blockedIds = new Set(
    missions.filter((m) => m.status === "blocked").map((m) => m.id),
  );

  const criticalEdges = new Set<string>();
  for (const m of missions) {
    if (!blockedIds.has(m.id)) continue;
    for (const dep of m.dependencies) {
      if (missionMap.has(dep.dependsOnId)) {
        const source = missionMap.get(dep.dependsOnId)!;
        if (source.status !== "done") {
          criticalEdges.add(`${dep.dependsOnId}->${m.id}`);
        }
      }
    }
  }
  return criticalEdges;
}
