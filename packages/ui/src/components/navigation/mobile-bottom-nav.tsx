import { type ReactNode } from "react";
import { cn } from "../../lib/cn.js";

export interface BottomNavItem {
  label: string;
  href: string;
  icon: ReactNode;
  badge?: number;
}

export interface MobileBottomNavProps {
  items: BottomNavItem[];
  currentPath: string;
  onNavigate: (href: string) => void;
}

export function MobileBottomNav({
  items,
  currentPath,
  onNavigate,
}: MobileBottomNavProps) {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 bg-[var(--color-bg-primary)] border-t border-[var(--color-border)] safe-area-bottom"
      role="navigation"
      aria-label="Navigation principale"
    >
      <div className="flex items-center justify-around h-16">
        {items.map((item) => {
          const isActive = currentPath.startsWith(item.href);
          return (
            <button
              key={item.href}
              onClick={() => onNavigate(item.href)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 flex-1 h-full relative transition-colors min-w-[64px]",
                "active:scale-95 touch-manipulation",
                isActive
                  ? "text-[var(--color-border-focus)]"
                  : "text-[var(--color-text-tertiary)]",
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="w-6 h-6 relative">
                {item.icon}
                {item.badge != null && item.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-medium leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
