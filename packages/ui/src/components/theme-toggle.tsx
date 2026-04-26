import { motion, AnimatePresence } from "framer-motion";
import { useTheme, type Theme } from "../theme/theme-provider.js";
import { cn } from "../lib/cn.js";

export interface ThemeToggleProps {
  collapsed?: boolean;
  className?: string;
}

const iconVariants = {
  initial: { scale: 0.5, rotate: -90, opacity: 0 },
  animate: { scale: 1, rotate: 0, opacity: 1 },
  exit: { scale: 0.5, rotate: 90, opacity: 0 },
};

const iconTransition = { type: "spring" as const, stiffness: 300, damping: 20, duration: 0.3 };

function MoonIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
    </svg>
  );
}

export function ThemeToggle({ collapsed = false, className }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();

  const cycle = () => {
    const order: Theme[] = ["light", "dark", "system"];
    const idx = order.indexOf(theme);
    setTheme(order[(idx + 1) % order.length]!);
  };

  const label =
    theme === "system" ? "Système" : theme === "dark" ? "Sombre" : "Clair";

  return (
    <motion.button
      onClick={cycle}
      whileTap={{ scale: 0.92 }}
      title={
        theme === "system" ? `Système (${resolvedTheme})` : label
      }
      className={cn(
        "flex items-center gap-2 w-full p-2 rounded text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-secondary)] transition-colors",
        collapsed && "justify-center",
        className,
      )}
    >
      <span className="relative w-4 h-4">
        <AnimatePresence mode="wait">
          <motion.span
            key={resolvedTheme}
            variants={iconVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={iconTransition}
            className="absolute inset-0"
          >
            {resolvedTheme === "dark" ? <MoonIcon /> : <SunIcon />}
          </motion.span>
        </AnimatePresence>
      </span>
      {!collapsed && (
        <motion.span
          key={label}
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          className="text-xs"
        >
          {label}
        </motion.span>
      )}
    </motion.button>
  );
}
