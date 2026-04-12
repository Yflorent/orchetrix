import { type HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn.js";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-primary-100 text-primary-800",
        secondary:
          "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]",
        success:
          "bg-success-bg text-[#065f46]",
        error:
          "bg-error-bg text-[#991b1b]",
        warning:
          "bg-warning-bg text-[#92400e]",
        info:
          "bg-info-bg text-[#1e40af]",
        outline:
          "border border-[var(--color-border)] text-[var(--color-text-secondary)]",
      },
      status: {
        backlog: "bg-[#868e9620] text-[#868e96]",
        todo: "bg-[#4dabf720] text-[#4dabf7]",
        inProgress: "bg-[#ffd43b20] text-[#b8860b]",
        inReview: "bg-[#da77f220] text-[#da77f2]",
        done: "bg-[#51cf6620] text-[#059669]",
        blocked: "bg-[#ff6b6b20] text-[#dc2626]",
        cancelled: "bg-[#adb5bd20] text-[#adb5bd]",
      },
      priority: {
        critical: "bg-[#ff000020] text-[#ff0000] font-semibold",
        high: "bg-[#ff6b3520] text-[#ff6b35]",
        medium: "bg-[#ffd43b20] text-[#b8860b]",
        low: "bg-[#51cf6620] text-[#059669]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BadgeVariantProps = VariantProps<typeof badgeVariants>;

interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, BadgeVariantProps {}

function Badge({ className, variant, status, priority, ...props }: BadgeProps) {
  return (
    <span
      className={cn(badgeVariants({ variant, status, priority, className }))}
      {...props}
    />
  );
}

export { Badge, badgeVariants, type BadgeProps };
