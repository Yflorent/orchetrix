import { type ReactNode } from "react";

export interface MobileHeaderProps {
  onMenuToggle: () => void;
  title?: string;
  actions?: ReactNode;
}

export function MobileHeader({
  onMenuToggle,
  title = "Orchestrix",
  actions,
}: MobileHeaderProps) {
  return (
    <header className="lg:hidden sticky top-0 z-20 flex items-center h-14 px-4 bg-[var(--color-bg-primary)] border-b border-[var(--color-border)]">
      <button
        onClick={onMenuToggle}
        className="w-10 h-10 flex items-center justify-center -ml-2 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] active:scale-95 touch-manipulation"
        aria-label="Ouvrir le menu"
      >
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 6h16M4 12h16M4 18h16"
          />
        </svg>
      </button>

      <span className="ml-3 text-base font-semibold text-[var(--color-text-primary)] truncate">
        {title}
      </span>

      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </header>
  );
}
