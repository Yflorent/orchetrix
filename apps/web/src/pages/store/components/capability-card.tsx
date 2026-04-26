import { motion } from "framer-motion";
import { Card, CardContent, Badge } from "@orchestrix/ui";
import { cardHover } from "@orchestrix/ui";
import { RatingStars } from "./rating-stars.js";
import {
  CATEGORY_LABELS,
  PRICING_LABELS,
  PRICING_COLORS,
  type MarketplaceListingItem,
} from "../types.js";

interface CapabilityCardProps {
  listing: MarketplaceListingItem;
  focused?: boolean;
  onClick: (id: string) => void;
}

function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function CapabilityCard({ listing, focused, onClick }: CapabilityCardProps) {
  return (
    <motion.div {...cardHover} layout>
      <Card
        className={`h-full cursor-pointer transition-all ${
          focused ? "ring-2 ring-primary-500 ring-offset-2" : ""
        } ${listing.isFeatured ? "border-[var(--color-border-focus)]/30" : ""}`}
        onClick={() => onClick(listing.id)}
      >
        <CardContent className="p-4 flex flex-col h-full">
          {listing.isFeatured && (
            <div className="flex items-center gap-1 mb-2">
              <span className="text-xs font-semibold text-[var(--color-border-focus)] uppercase tracking-wider">
                Mis en avant
              </span>
            </div>
          )}

          <div className="flex items-start gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-[var(--color-bg-tertiary)] flex items-center justify-center text-lg shrink-0">
              {listing.icon}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-[var(--color-text-primary)] text-sm leading-tight truncate">
                {listing.title}
              </h3>
              <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                {listing.author?.name ?? "Inconnu"} · v{listing.version ?? "1.0.0"}
              </p>
            </div>
          </div>

          <p className="text-sm text-[var(--color-text-secondary)] line-clamp-2 mb-3 flex-1">
            {listing.shortDescription}
          </p>

          <div className="flex items-center gap-2 flex-wrap mb-3">
            <Badge variant="secondary" className="text-xs">
              {CATEGORY_LABELS[listing.category]}
            </Badge>
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${PRICING_COLORS[listing.pricingModel]}`}>
              {PRICING_LABELS[listing.pricingModel]}
            </span>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--color-border)]">
            <RatingStars rating={listing.avgRating} count={listing.ratingCount} />
            <div className="flex items-center gap-1 text-xs text-[var(--color-text-tertiary)]">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M8 2v8l4 4M4 14l4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {formatCount(listing.installCount)}
            </div>
          </div>

          {listing.isInstalled && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M13 4L6 11l-3-3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Installée
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
