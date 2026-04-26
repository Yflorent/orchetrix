import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { WidgetType } from "./types.js";
import { WIDGET_REGISTRY, WIDGET_TYPES } from "./widget-registry.js";

interface WidgetPickerProps {
  onAdd: (type: WidgetType) => void;
}

export function WidgetPicker({ onAdd }: WidgetPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="text-xs px-3 py-1.5 rounded-md bg-[var(--color-border-focus)] text-white font-medium hover:opacity-90 transition-opacity"
      >
        + Ajouter un widget
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              role="menu"
              className="absolute right-0 mt-2 w-72 z-40 rounded-lg bg-[var(--color-bg-elevated)] border border-[var(--color-border)] shadow-lg overflow-hidden"
            >
              {WIDGET_TYPES.map((type) => {
                const def = WIDGET_REGISTRY[type];
                return (
                  <button
                    key={type}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onAdd(type);
                      setOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[var(--color-bg-tertiary)] transition-colors border-b border-[var(--color-border)] last:border-b-0"
                  >
                    <p className="text-sm font-medium text-[var(--color-text-primary)]">
                      {def.label}
                    </p>
                    <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                      {def.description}
                    </p>
                  </button>
                );
              })}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
