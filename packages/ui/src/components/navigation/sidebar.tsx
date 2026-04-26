import { useState, type ReactNode } from "react";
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
  // Children are expanded by default so the user doesn't have to click a
  // section just to discover what's inside. They can collapse any section
  // via the chevron; state is kept in memory for the session.
  const [manuallyCollapsed, setManuallyCollapsed] = useState<Set<string>>(
    () => new Set(),
  );
  const toggleSection = (href: string) =>
    setManuallyCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(href)) next.delete(href);
      else next.add(href);
      return next;
    });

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
          const hasChildren = !!item.children && item.children.length > 0;
          const isCollapsedSection = manuallyCollapsed.has(item.href);
          const showChildren =
            !collapsed && hasChildren && !isCollapsedSection;

          return (
            <div key={item.href} className="px-2 mb-0.5">
              <div
                className={cn(
                  "relative group w-full flex items-center text-sm transition-colors rounded-md",
                  collapsed ? "justify-center px-2 py-2" : "pl-3 pr-1.5 py-1.5",
                  isActive
                    ? "bg-[var(--color-surface-active)] text-[var(--color-text-primary)] font-medium"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]",
                )}
              >
                {isActive && !collapsed && (
                  <span
                    aria-hidden
                    className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-[var(--color-border-focus)]"
                  />
                )}
                <button
                  onClick={() => onNavigate(item.href)}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "flex items-center gap-2.5 flex-1 min-w-0",
                    collapsed && "justify-center",
                  )}
                >
                  <span className="w-4 h-4 flex-shrink-0 relative text-current opacity-90">
                    {item.icon}
                    {item.badge != null && item.badge > 0 && (
                      <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 flex items-center justify-center rounded-full bg-[var(--color-danger)] text-white text-[9px] font-semibold leading-none">
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </span>
                  {!collapsed && <span className="truncate text-left">{item.label}</span>}
                </button>
                {!collapsed && hasChildren && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSection(item.href);
                    }}
                    aria-label={isCollapsedSection ? "Déplier" : "Replier"}
                    className="ml-0.5 p-0.5 rounded text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100 data-[expanded=true]:opacity-60"
                    data-expanded={!isCollapsedSection}
                  >
                    <svg
                      className={cn(
                        "w-3 h-3 transition-transform",
                        isCollapsedSection ? "-rotate-90" : "rotate-0",
                      )}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.5}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                )}
              </div>

              {showChildren && (
                <div className="mt-0.5 ml-[22px] pl-3 border-l border-[var(--color-border)] space-y-0.5">
                  {item.children!.map((child) => {
                    const childActive = currentPath === child.href;
                    return (
                      <button
                        key={child.href}
                        onClick={() => onNavigate(child.href)}
                        className={cn(
                          "w-full text-left px-2 py-1 text-[13px] rounded transition-colors",
                          childActive
                            ? "text-[var(--color-text-primary)] font-medium bg-[var(--color-surface-hover)]"
                            : "text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]",
                        )}
                      >
                        {child.label}
                      </button>
                    );
                  })}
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
