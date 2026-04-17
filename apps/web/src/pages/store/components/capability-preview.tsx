import { useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button, Badge } from "@orchestrix/ui";
import { RatingStars } from "./rating-stars.js";
import {
  CATEGORY_LABELS,
  CATEGORY_ICONS,
  PRICING_LABELS,
  PRICING_COLORS,
  type MarketplaceListingItem,
} from "../mock-data.js";

interface CapabilityPreviewProps {
  listing: MarketplaceListingItem | null;
  onClose: () => void;
  onInstall: (id: string) => void;
  onViewDetail: (id: string) => void;
}

function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function formatPrice(cents: number, currency: string): string {
  if (cents === 0) return "Gratuit";
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency }).format(cents / 100);
}

export function CapabilityPreview({ listing, onClose, onInstall, onViewDetail }: CapabilityPreviewProps) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && listing) onClose();
    },
    [listing, onClose],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <AnimatePresence>
      {listing && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-[var(--color-bg-primary)] shadow-2xl z-50 overflow-y-auto"
          >
            <div className="p-6">
              {/* Close button */}
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-tertiary)] cursor-pointer"
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 5l10 10M15 5l-10 10" strokeLinecap="round" />
                </svg>
              </button>

              {/* Header */}
              <div className="flex items-start gap-4 mb-6">
                <div className="w-14 h-14 rounded-xl bg-[var(--color-bg-tertiary)] flex items-center justify-center text-2xl shrink-0">
                  {listing.icon}
                </div>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
                    {listing.title}
                  </h2>
                  <p className="text-sm text-[var(--color-text-tertiary)] mt-0.5">
                    Par {listing.author.icon ?? ""} {listing.author.name}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="secondary">v{listing.version}</Badge>
                    <Badge variant="secondary">
                      {CATEGORY_ICONS[listing.category]} {CATEGORY_LABELS[listing.category]}
                    </Badge>
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${PRICING_COLORS[listing.pricingModel]}`}>
                      {PRICING_LABELS[listing.pricingModel]}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-4 mb-6 p-4 rounded-lg bg-[var(--color-surface)]">
                <div className="text-center">
                  <div className="text-lg font-bold text-[var(--color-text-primary)]">
                    {formatCount(listing.installCount)}
                  </div>
                  <div className="text-xs text-[var(--color-text-tertiary)]">Installations</div>
                </div>
                <div className="text-center">
                  <div className="flex justify-center mb-0.5">
                    <RatingStars rating={listing.avgRating} size="md" />
                  </div>
                  <div className="text-xs text-[var(--color-text-tertiary)]">
                    {listing.ratingCount} avis
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-bold text-[var(--color-text-primary)]">
                    {formatPrice(listing.priceCents, listing.currency)}
                  </div>
                  <div className="text-xs text-[var(--color-text-tertiary)]">Prix</div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-3 mb-6">
                {listing.isInstalled ? (
                  <Button variant="secondary" size="sm" className="flex-1" disabled>
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1.5">
                      <path d="M13 4L6 11l-3-3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Déjà installée
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" className="flex-1" onClick={() => onInstall(listing.id)}>
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1.5">
                      <path d="M8 2v8M4 7l4 4 4-4M3 13h10" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Installer
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => onViewDetail(listing.id)}>
                  Détails
                </Button>
              </div>

              {/* Description */}
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">Description</h3>
                <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                  {listing.longDescription ?? listing.shortDescription}
                </p>
              </div>

              {/* Tags */}
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">Tags</h3>
                <div className="flex flex-wrap gap-1.5">
                  {listing.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] px-2.5 py-0.5 text-xs"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Metadata */}
              <div className="space-y-2 text-sm border-t border-[var(--color-border)] pt-4">
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Catégorie</span>
                  <span className="text-[var(--color-text-primary)]">{CATEGORY_LABELS[listing.category]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Version</span>
                  <span className="text-[var(--color-text-primary)]">{listing.version}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Modèle tarifaire</span>
                  <span className="text-[var(--color-text-primary)]">{PRICING_LABELS[listing.pricingModel]}</span>
                </div>
                {listing.publishedAt && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-text-tertiary)]">Publié le</span>
                    <span className="text-[var(--color-text-primary)]">
                      {new Date(listing.publishedAt).toLocaleDateString("fr-FR")}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-tertiary)]">Mis à jour</span>
                  <span className="text-[var(--color-text-primary)]">
                    {new Date(listing.updatedAt).toLocaleDateString("fr-FR")}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
