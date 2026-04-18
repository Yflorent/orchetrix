import { useEffect, useRef, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../../lib/cn.js";
import { useSwipeGesture } from "../../hooks/use-swipe-gesture.js";

export interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  badge?: number;
  children?: { label: string; href: string }[];
}

export interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  currentPath: string;
  onNavigate: (href: string) => void;
  header?: ReactNode;
}

export function MobileDrawer({
  open,
  onClose,
  items,
  currentPath,
  onNavigate,
  header,
}: MobileDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  useSwipeGesture(drawerRef, { onSwipeLeft: onClose });

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const handleNav = (href: string) => {
    onNavigate(href);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.nav
            ref={drawerRef}
            className="fixed inset-y-0 left-0 z-50 w-72 bg-[var(--color-bg-primary)] border-r border-[var(--color-border)] shadow-xl flex flex-col"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            role="navigation"
            aria-label="Menu principal"
          >
            {header && (
              <div className="px-4 py-4 border-b border-[var(--color-border)]">
                {header}
              </div>
            )}

            <div className="flex-1 overflow-y-auto py-2">
              {items.map((item) => {
                const isActive =
                  currentPath === item.href ||
                  item.children?.some((c) => currentPath === c.href);

                return (
                  <div key={item.href}>
                    <button
                      onClick={() => handleNav(item.href)}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors min-h-[44px]",
                        isActive
                          ? "bg-[var(--color-surface-active)] text-[var(--color-text-primary)]"
                          : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]",
                      )}
                    >
                      <span className="w-5 h-5 flex-shrink-0 relative">
                        {item.icon}
                        {item.badge != null && item.badge > 0 && (
                          <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
                            {item.badge > 99 ? "99+" : item.badge}
                          </span>
                        )}
                      </span>
                      {item.label}
                    </button>
                    {item.children && isActive && (
                      <div className="ml-8 border-l border-[var(--color-border)]">
                        {item.children.map((child) => (
                          <button
                            key={child.href}
                            onClick={() => handleNav(child.href)}
                            className={cn(
                              "w-full text-left px-4 py-2 text-sm transition-colors min-h-[40px]",
                              currentPath === child.href
                                ? "text-[var(--color-text-primary)] font-medium"
                                : "text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]",
                            )}
                          >
                            {child.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.nav>
        </>
      )}
    </AnimatePresence>
  );
}
