import { motion } from "framer-motion";
import type { OrganisationTemplate } from "@orchestrix/shared";

interface TemplateCardProps {
  template: OrganisationTemplate;
  selected: boolean;
  onSelect: (id: string) => void;
  index: number;
}

const iconMap: Record<string, string> = {
  rocket: "\u{1F680}",
  building: "\u{1F3E2}",
  globe: "\u{1F30D}",
};

export function TemplateCard({
  template,
  selected,
  onSelect,
  index,
}: TemplateCardProps) {
  return (
    <motion.button
      type="button"
      onClick={() => onSelect(template.id)}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.1, ease: "easeOut" }}
      whileHover={{ scale: 1.03, y: -4 }}
      whileTap={{ scale: 0.98 }}
      className={`
        relative flex flex-col items-start gap-3 rounded-xl border-2 p-6 text-left
        transition-colors cursor-pointer w-full
        ${
          selected
            ? "border-[var(--color-border-focus)] bg-[var(--color-bg-elevated)] shadow-lg"
            : "border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-hover)] shadow-sm hover:shadow-md"
        }
      `}
    >
      {selected && (
        <motion.div
          layoutId="template-selected-indicator"
          className="absolute top-3 right-3 w-6 h-6 rounded-full flex items-center justify-center text-white text-xs"
          style={{ backgroundColor: template.color }}
          initial={false}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        >
          ✓
        </motion.div>
      )}

      <div
        className="w-12 h-12 rounded-lg flex items-center justify-center text-2xl"
        style={{ backgroundColor: `${template.color}15` }}
      >
        {iconMap[template.icon] ?? "📦"}
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">
          {template.name}
        </h3>
        <span
          className="text-xs font-medium rounded-full px-2 py-0.5 inline-block w-fit"
          style={{
            backgroundColor: `${template.color}15`,
            color: template.color,
          }}
        >
          {template.agentCount}
        </span>
      </div>

      <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
        {template.description}
      </p>

      <motion.div
        className="h-0.5 rounded-full w-full mt-auto"
        style={{ backgroundColor: template.color }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: selected ? 1 : 0 }}
        transition={{ duration: 0.3 }}
      />
    </motion.button>
  );
}
