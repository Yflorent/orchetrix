import { useBudget } from "../hooks/use-budget.js";

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function getBadgeColor(percentUsed: number): string {
  if (percentUsed >= 100) return "var(--color-danger, #ef4444)";
  if (percentUsed >= 80) return "var(--color-warning, #f97316)";
  if (percentUsed >= 60) return "var(--color-caution, #eab308)";
  return "var(--color-success, #22c55e)";
}

export function BudgetBadge({ collapsed }: { collapsed: boolean }) {
  const { budget, isLoading } = useBudget();

  if (isLoading || !budget || budget.monthlyCents === 0) return null;

  const color = getBadgeColor(budget.percentUsed);

  if (collapsed) {
    return (
      <div
        className="w-8 h-8 rounded-md flex items-center justify-center text-xs font-semibold"
        style={{ backgroundColor: color, color: "#fff" }}
        title={`${formatCents(budget.spentCents)} / ${formatCents(budget.monthlyCents)} (${budget.percentUsed}%)`}
      >
        {budget.percentUsed}%
      </div>
    );
  }

  return (
    <div
      className="px-3 py-2 rounded-md text-xs font-medium"
      style={{ border: `1px solid ${color}` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--color-text-secondary)]">Budget</span>
        <span style={{ color }}>{budget.percentUsed}%</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-[var(--color-bg-tertiary)] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${Math.min(budget.percentUsed, 100)}%`, backgroundColor: color }}
        />
      </div>
      <div className="mt-1 text-[var(--color-text-secondary)]">
        {formatCents(budget.spentCents)} / {formatCents(budget.monthlyCents)}
      </div>
    </div>
  );
}
