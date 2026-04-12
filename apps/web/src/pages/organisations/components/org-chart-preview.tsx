import { motion, AnimatePresence } from "framer-motion";
import type { AgentNode } from "@orchestrix/shared";

interface OrgChartPreviewProps {
  root: AgentNode;
  color: string;
}

const roleColors: Record<string, string> = {
  ceo: "#6366f1",
  cto: "#6366f1",
  director: "#8b5cf6",
  vp: "#a855f7",
  manager: "#3b82f6",
  lead: "#0ea5e9",
  developer: "#10b981",
  designer: "#f59e0b",
  qa: "#ef4444",
};

function NodeBox({
  node,
  depth,
  color,
}: {
  node: AgentNode;
  depth: number;
  color: string;
}) {
  const nodeColor = roleColors[node.role] ?? color;

  return (
    <motion.div
      className="flex flex-col items-center gap-2"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, delay: depth * 0.08 }}
    >
      <div
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-white text-xs font-medium shadow-sm whitespace-nowrap"
        style={{ backgroundColor: nodeColor }}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
        {node.name}
      </div>

      {node.children && node.children.length > 0 && (
        <>
          <div
            className="w-px h-3"
            style={{ backgroundColor: `${nodeColor}40` }}
          />
          <div className="flex gap-3 relative">
            {node.children.length > 1 && (
              <div
                className="absolute top-0 left-1/2 -translate-x-1/2 h-px"
                style={{
                  backgroundColor: `${nodeColor}30`,
                  width: `calc(100% - 2rem)`,
                }}
              />
            )}
            {node.children.map((child) => (
              <div key={child.id} className="flex flex-col items-center">
                <div
                  className="w-px h-3"
                  style={{ backgroundColor: `${nodeColor}30` }}
                />
                <NodeBox node={child} depth={depth + 1} color={color} />
              </div>
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}

export function OrgChartPreview({ root, color }: OrgChartPreviewProps) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={root.id}
        className="flex justify-center overflow-x-auto py-4 px-2"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.3 }}
      >
        <NodeBox node={root} depth={0} color={color} />
      </motion.div>
    </AnimatePresence>
  );
}
