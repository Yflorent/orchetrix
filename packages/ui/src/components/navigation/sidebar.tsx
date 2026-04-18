import { type ReactNode } from "react";
import { cn } from "../../lib/cn.js";
import type { NavItem } from "./mobile-drawer.js";

export interface SidebarProps {
  items: NavItem[];
  currentPath: string;
  onNavigate: (href: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  header?: ReactNode;
  footer?: ReactNode;
}

export function Sidebar({
  items,
  currentPath,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
  header,
  footer,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        "hidden lg:flex flex-col h-screen sticky top-0 bg-[var(--color-bg-primary)] border-r border-[var(--color-border)] transition-[width] duration-200",
        collapsed ? "w-16" : "w-60",
      )}
    >
      {header && (
        <div
          className={cn(
            "flex items-center border-b border-[var(--color-border)] h-14",
            collapsed ? "justify-center px-2" : "px-4",
          )}
        >
          {header}
        </div>
      )}

      <nav className="flex-1 overflow-y-auto py-2" aria-label="Navigation">
        {items.map((item) => {
          const isActive =
            currentPath === item.href ||
            item.children?.some((c) => currentPath === c.href);

          return (
            <div key={item.href}>
              <button
                onClick={() => onNavigate(item.href)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "w-full flex items-center gap-3 text-sm font-medium transition-colors",
                  collapsed
                    ? "justify-center px-2 py-3"
                    : "px-4 py-2.5",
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
                {!collapsed && <span>{item.label}</span>}
              </button>

              {!collapsed && item.children && isActive && (
                <div className="ml-8 border-l border-[var(--color-border)]">
                  {item.children.map((child) => (
                    <button
                      key={child.href}
                      onClick={() => onNavigate(child.href)}
                      className={cn(
                        "w-full text-left px-4 py-1.5 text-sm transition-colors",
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
      </nav>

      {(footer || onToggleCollapse) && (
        <div className="border-t border-[var(--color-border)] p-2">
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="w-full flex items-center justify-center p-2 rounded text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-secondary)] transition-colors"
              aria-label={collapsed ? "Étendre le menu" : "Réduire le menu"}
            >
              <svg
                className={cn(
                  "w-4 h-4 transition-transform",
                  collapsed && "rotate-180",
                )}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
                />
              </svg>
            </button>
          )}
          {footer}
        </div>
      )}
    </aside>
  );
}
