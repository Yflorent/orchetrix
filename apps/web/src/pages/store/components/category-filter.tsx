import { motion } from "framer-motion";
import {
  CATEGORY_LABELS,
  CATEGORY_ICONS,
  type CapabilityCategory,
} from "../mock-data.js";

const ALL_CATEGORIES: CapabilityCategory[] = [
  "development", "testing", "devops", "security", "data",
  "communication", "design", "analytics", "ai", "integration",
];

interface CategoryFilterProps {
  selected: CapabilityCategory[];
  onToggle: (cat: CapabilityCategory) => void;
}

export function CategoryFilter({ selected, onToggle }: CategoryFilterProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {ALL_CATEGORIES.map((cat) => {
        const active = selected.includes(cat);
        return (
          <motion.button
            key={cat}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onToggle(cat)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
              active
                ? "bg-primary-600 text-white shadow-sm"
                : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)]"
            }`}
          >
            <span>{CATEGORY_ICONS[cat]}</span>
            <span>{CATEGORY_LABELS[cat]}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
