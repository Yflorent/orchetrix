import { motion, AnimatePresence } from "framer-motion";
import { fadeIn } from "@orchestrix/ui";
import { type KnowledgeTag } from "../mock-data.js";

interface TagFilterProps {
  tags: KnowledgeTag[];
  selectedTags: string[];
  onToggle: (tagId: string) => void;
}

export function TagFilter({ tags, selectedTags, onToggle }: TagFilterProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <AnimatePresence>
        {tags.map((tag) => {
          const active = selectedTags.includes(tag.id);
          return (
            <motion.button
              key={tag.id}
              {...fadeIn}
              onClick={() => onToggle(tag.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all cursor-pointer border ${
                active
                  ? "border-transparent text-white shadow-sm"
                  : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)]"
              }`}
              style={active ? { backgroundColor: tag.color } : undefined}
            >
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: active ? "rgba(255,255,255,0.6)" : tag.color }}
              />
              {tag.name}
              <span className={`text-[10px] ${active ? "text-white/70" : "text-[var(--color-text-tertiary)]"}`}>
                {tag.documentCount}
              </span>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
