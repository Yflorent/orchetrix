import { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@orchestrix/ui";
import { fadeIn } from "@orchestrix/ui";
import type { KnowledgeDocumentItem } from "../mock-data.js";

interface KnowledgeGraphProps {
  documents: KnowledgeDocumentItem[];
  onSelect: (id: string) => void;
}

interface GraphNode {
  id: string;
  title: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  status: string;
  tagColor: string;
}

interface GraphEdge {
  source: string;
  target: string;
  weight: number;
}

const STATUS_NODE_COLORS: Record<string, string> = {
  indexed: "#059669",
  pending: "#d97706",
  archived: "#6b7280",
  failed: "#dc2626",
};

function buildGraph(docs: KnowledgeDocumentItem[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const centerX = 400;
  const centerY = 300;
  const radius = 200;

  const nodes: GraphNode[] = docs.map((doc, i) => {
    const angle = (2 * Math.PI * i) / docs.length;
    return {
      id: doc.id,
      title: doc.title.length > 30 ? doc.title.slice(0, 30) + "…" : doc.title,
      x: centerX + radius * Math.cos(angle) + (Math.random() - 0.5) * 40,
      y: centerY + radius * Math.sin(angle) + (Math.random() - 0.5) * 40,
      vx: 0,
      vy: 0,
      status: doc.status,
      tagColor: doc.tags[0]?.color ?? "#6366f1",
    };
  });

  const edges: GraphEdge[] = [];
  const nodeIds = new Set(docs.map((d) => d.id));
  for (const doc of docs) {
    for (const rel of doc.relatedDocuments) {
      if (nodeIds.has(rel.id) && doc.id < rel.id) {
        edges.push({ source: doc.id, target: rel.id, weight: rel.weight });
      }
    }
  }

  return { nodes, edges };
}

function simulateForce(nodes: GraphNode[], edges: GraphEdge[], iterations: number) {
  const repulsion = 3000;
  const attraction = 0.005;
  const damping = 0.85;

  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const ni = nodes[i]!;
        const nj = nodes[j]!;
        const dx = ni.x - nj.x;
        const dy = ni.y - nj.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = repulsion / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        ni.vx += fx;
        ni.vy += fy;
        nj.vx -= fx;
        nj.vy -= fy;
      }
    }

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    for (const edge of edges) {
      const s = nodeMap.get(edge.source);
      const t = nodeMap.get(edge.target);
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = dist * attraction * edge.weight;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      s.vx += fx;
      s.vy += fy;
      t.vx -= fx;
      t.vy -= fy;
    }

    for (const node of nodes) {
      node.vx *= damping;
      node.vy *= damping;
      node.x += node.vx;
      node.y += node.vy;
      node.x = Math.max(60, Math.min(740, node.x));
      node.y = Math.max(30, Math.min(570, node.y));
    }
  }
}

export function KnowledgeGraph({ documents, onSelect }: KnowledgeGraphProps) {
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const { nodes, edges } = useMemo(() => {
    const graph = buildGraph(documents.slice(0, 40));
    simulateForce(graph.nodes, graph.edges, 80);
    return graph;
  }, [documents]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const highlightedEdges = useMemo(() => {
    if (!hoveredNode) return new Set<string>();
    return new Set(
      edges
        .filter((e) => e.source === hoveredNode || e.target === hoveredNode)
        .map((e) => `${e.source}-${e.target}`),
    );
  }, [edges, hoveredNode]);

  if (documents.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Aucun document pour afficher le graphe de relations.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <motion.div {...fadeIn}>
      <Card>
        <CardContent className="p-0 overflow-hidden">
          <svg
            ref={svgRef}
            viewBox="0 0 800 600"
            className="w-full h-[500px]"
          >
            <defs>
              <filter id="glow">
                <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {edges.map((edge) => {
              const s = nodeMap.get(edge.source);
              const t = nodeMap.get(edge.target);
              if (!s || !t) return null;
              const key = `${edge.source}-${edge.target}`;
              const highlighted = highlightedEdges.has(key);
              return (
                <line
                  key={key}
                  x1={s.x}
                  y1={s.y}
                  x2={t.x}
                  y2={t.y}
                  stroke={highlighted ? "var(--color-border-focus)" : "var(--color-border)"}
                  strokeWidth={highlighted ? 2 : 1}
                  strokeOpacity={hoveredNode && !highlighted ? 0.15 : highlighted ? 0.8 : 0.3}
                />
              );
            })}

            {nodes.map((node) => {
              const isHovered = hoveredNode === node.id;
              const isConnected =
                hoveredNode &&
                edges.some(
                  (e) =>
                    (e.source === hoveredNode && e.target === node.id) ||
                    (e.target === hoveredNode && e.source === node.id),
                );
              const dimmed = hoveredNode && !isHovered && !isConnected;

              return (
                <g
                  key={node.id}
                  onMouseEnter={() => setHoveredNode(node.id)}
                  onMouseLeave={() => setHoveredNode(null)}
                  onClick={() => onSelect(node.id)}
                  style={{ cursor: "pointer" }}
                >
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isHovered ? 10 : 7}
                    fill={STATUS_NODE_COLORS[node.status] ?? node.tagColor}
                    opacity={dimmed ? 0.2 : 1}
                    filter={isHovered ? "url(#glow)" : undefined}
                  />
                  <text
                    x={node.x}
                    y={node.y + 18}
                    textAnchor="middle"
                    fontSize="9"
                    fill="var(--color-text-secondary)"
                    opacity={dimmed ? 0.2 : 0.8}
                  >
                    {node.title}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="px-4 pb-3 flex items-center gap-4 text-[10px] text-[var(--color-text-tertiary)]">
            {Object.entries(STATUS_NODE_COLORS).map(([status, color]) => (
              <span key={status} className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                {status}
              </span>
            ))}
            <span className="ml-auto">{nodes.length} documents · {edges.length} liens</span>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
