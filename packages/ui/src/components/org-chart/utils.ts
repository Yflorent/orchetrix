import type { Node, Edge } from "@xyflow/react";
import type { OrgAgent } from "./types.js";

interface LayoutNode {
  id: string;
  children: LayoutNode[];
  width: number;
  x: number;
  y: number;
}

const NODE_WIDTH = 220;
const NODE_HEIGHT = 80;
const NODE_WIDTH_COMPACT = 160;
const NODE_HEIGHT_COMPACT = 56;
const H_GAP = 40;
const V_GAP = 80;

function buildTree(agents: OrgAgent[]): LayoutNode[] {
  const map = new Map<string, LayoutNode>();
  const roots: LayoutNode[] = [];

  for (const agent of agents) {
    map.set(agent.id, { id: agent.id, children: [], width: 0, x: 0, y: 0 });
  }

  for (const agent of agents) {
    const node = map.get(agent.id);
    if (!node) continue;
    const parent = agent.reportsTo ? map.get(agent.reportsTo) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function computeSubtreeWidth(node: LayoutNode, compact: boolean): number {
  const nodeW = compact ? NODE_WIDTH_COMPACT : NODE_WIDTH;
  if (node.children.length === 0) {
    node.width = nodeW;
    return nodeW;
  }

  let totalWidth = 0;
  for (const child of node.children) {
    totalWidth += computeSubtreeWidth(child, compact);
  }
  totalWidth += (node.children.length - 1) * H_GAP;

  node.width = Math.max(nodeW, totalWidth);
  return node.width;
}

function assignPositions(
  node: LayoutNode,
  x: number,
  y: number,
  compact: boolean,
): void {
  const nodeW = compact ? NODE_WIDTH_COMPACT : NODE_WIDTH;
  node.x = x + node.width / 2 - nodeW / 2;
  node.y = y;

  if (node.children.length === 0) return;

  const vGap = compact ? V_GAP * 0.75 : V_GAP;
  const nodeH = compact ? NODE_HEIGHT_COMPACT : NODE_HEIGHT;
  let childX = x;

  for (const child of node.children) {
    assignPositions(child, childX, y + nodeH + vGap, compact);
    childX += child.width + H_GAP;
  }
}

function collectNodes(
  layoutNode: LayoutNode,
  agentMap: Map<string, OrgAgent>,
  compact: boolean,
): Node[] {
  const agent = agentMap.get(layoutNode.id);
  if (!agent) return [];

  const nodes: Node[] = [
    {
      id: agent.id,
      type: "agentNode",
      position: { x: layoutNode.x, y: layoutNode.y },
      data: { agent, compact },
    },
  ];

  for (const child of layoutNode.children) {
    nodes.push(...collectNodes(child, agentMap, compact));
  }

  return nodes;
}

export function layoutAgents(
  agents: OrgAgent[],
  compact = false,
): { nodes: Node[]; edges: Edge[] } {
  if (agents.length === 0) return { nodes: [], edges: [] };

  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const roots = buildTree(agents);

  for (const root of roots) {
    computeSubtreeWidth(root, compact);
  }

  let offsetX = 0;
  for (const root of roots) {
    assignPositions(root, offsetX, 0, compact);
    offsetX += root.width + H_GAP * 2;
  }

  const nodes: Node[] = [];
  for (const root of roots) {
    nodes.push(...collectNodes(root, agentMap, compact));
  }

  const edges: Edge[] = agents
    .filter(
      (a): a is OrgAgent & { reportsTo: string } =>
        typeof a.reportsTo === "string" && agentMap.has(a.reportsTo),
    )
    .map((a) => ({
      id: `${a.reportsTo}-${a.id}`,
      source: a.reportsTo,
      target: a.id,
      type: "hierarchyEdge",
      animated: true,
    }));

  return { nodes, edges };
}

export function getAncestorPath(
  agentId: string | null,
  agents: OrgAgent[],
): Set<string> {
  if (!agentId) return new Set();
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const path = new Set<string>();
  let current = agentId;
  while (current) {
    path.add(current);
    const agent = agentMap.get(current);
    current = agent?.reportsTo ?? "";
  }
  return path;
}

export function getHighlightedEdges(
  ancestorPath: Set<string>,
  agents: OrgAgent[],
): Set<string> {
  const edgeIds = new Set<string>();
  for (const id of ancestorPath) {
    const agent = agents.find((a) => a.id === id);
    if (agent?.reportsTo && ancestorPath.has(agent.reportsTo)) {
      edgeIds.add(`${agent.reportsTo}-${id}`);
    }
  }
  return edgeIds;
}
