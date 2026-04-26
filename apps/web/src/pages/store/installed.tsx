import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router";
import {
  Button,
  Input,
  Card,
  CardContent,
  Badge,
  TooltipProvider,
} from "@orchestrix/ui";
import { pageTransition, listStagger, cardHover } from "@orchestrix/ui";
import { useInstalledCapabilities } from "./use-store.js";
import { RatingStars } from "./components/rating-stars.js";
import {
  CATEGORY_LABELS,
  PRICING_LABELS,
  PRICING_COLORS,
  type InstalledCapability,
} from "./types.js";

const STATUS_CONFIG: Record<InstalledCapability["status"], { label: string; color: string }> = {
  active: { label: "Active", color: "bg-emerald-100 text-emerald-800" },
  disabled: { label: "Désactivée", color: "bg-gray-100 text-gray-700" },
  update_available: { label: "Mise à jour", color: "bg-amber-100 text-amber-800" },
};

function InstalledCard({
  capability,
  onUninstall,
  onUpdate,
  onToggle,
}: {
  capability: InstalledCapability;
  onUninstall: (id: string) => void;
  onUpdate: (id: string) => void;
  onToggle: (id: string) => void;
}) {
  const { listing } = capability;
  const statusConf = STATUS_CONFIG[capability.status];

  return (
    <motion.div {...cardHover} layout>
      <Card className={capability.status === "update_available" ? "border-amber-200" : ""}>
        <CardContent className="p-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[var(--color-bg-tertiary)] flex items-center justify-center text-xl shrink-0">
              {listing.icon}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[var(--color-text-primary)] text-sm">
                    {listing.title}
                  </h3>
                  <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">
                    {listing.author.name} · v{capability.installedVersion}
                    {capability.status === "update_available" && (
                      <span className="text-amber-600 ml-1">
                        (v{capability.latestVersion} disponible)
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusConf.color}`}>
                    {statusConf.label}
                  </span>
                </div>
              </div>

              <p className="text-sm text-[var(--color-text-secondary)] mt-2 line-clamp-1">
                {listing.shortDescription}
              </p>

              <div className="flex items-center gap-3 mt-3 flex-wrap">
                <Badge variant="secondary" className="text-xs">
                  {CATEGORY_LABELS[listing.category]}
                </Badge>
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${PRICING_COLORS[listing.pricingModel]}`}>
                  {PRICING_LABELS[listing.pricingModel]}
                </span>
                <RatingStars rating={listing.avgRating} count={listing.ratingCount} />
                <div className="flex items-center gap-1 text-xs text-[var(--color-text-tertiary)]">
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <circle cx="8" cy="8" r="6" />
                    <path d="M8 5v3l2 2" strokeLinecap="round" />
                  </svg>
                  {new Date(capability.installedAt).toLocaleDateString("fr-FR")}
                </div>
              </div>

              {capability.assignedAgents.length > 0 && (
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-xs text-[var(--color-text-tertiary)]">Agents :</span>
                  {capability.assignedAgents.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center rounded-full bg-[var(--color-bg-tertiary)] px-2 py-0.5 text-xs text-[var(--color-text-secondary)]"
                    >
                      {a.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[var(--color-border)]">
                {capability.status === "update_available" && (
                  <Button variant="primary" size="sm" onClick={() => onUpdate(capability.id)}>
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1">
                      <path d="M8 12V4M4 8l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Mettre à jour
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onToggle(capability.id)}
                >
                  {capability.status === "disabled" ? "Activer" : "Désactiver"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onUninstall(capability.id)} className="text-red-600 hover:text-red-700 hover:bg-red-50 ml-auto">
                  Désinstaller
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export function InstalledPage() {
  const { installed, loading } = useInstalledCapabilities();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<InstalledCapability["status"] | "all">("all");
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    let result = [...installed];
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (c) =>
          c.listing.title.toLowerCase().includes(q) ||
          c.listing.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    if (statusFilter !== "all") {
      result = result.filter((c) => c.status === statusFilter);
    }
    return result;
  }, [installed, search, statusFilter]);

  const updateCount = installed.filter((c) => c.status === "update_available").length;

  return (
    <TooltipProvider>
      <motion.div {...pageTransition} className="max-w-[1000px] mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate("/store")}
                className="p-1.5 rounded-lg hover:bg-[var(--color-surface-hover)] text-[var(--color-text-tertiary)] cursor-pointer"
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M13 4l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <h1 className="text-xl font-medium text-[var(--color-text-primary)] tracking-tight">Capacités installées</h1>
            </div>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1 ml-9">
              {installed.length} capacité{installed.length !== 1 ? "s" : ""} installée{installed.length !== 1 ? "s" : ""}
              {updateCount > 0 && (
                <span className="text-amber-600 ml-1">
                  · {updateCount} mise{updateCount > 1 ? "s" : ""} à jour
                </span>
              )}
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={() => navigate("/store")}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1.5">
              <path d="M8 3v10M3 8h10" strokeLinecap="round" />
            </svg>
            Explorer le store
          </Button>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex-1">
            <Input
              type="text"
              placeholder="Rechercher dans les capacités installées..."
              value={search}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="flex items-center rounded-lg border border-[var(--color-border)] overflow-hidden">
            {(["all", "active", "update_available", "disabled"] as const).map((s) => {
              const labels = { all: "Toutes", active: "Actives", update_available: "Mises à jour", disabled: "Désactivées" };
              return (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    statusFilter === s
                      ? "bg-primary-600 text-white"
                      : "text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface-hover)]"
                  }`}
                >
                  {labels[s]}
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="flex gap-4">
                    <div className="w-12 h-12 bg-[var(--color-bg-tertiary)] animate-pulse rounded-xl" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-1/3 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                      <div className="h-3 w-2/3 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                      <div className="h-3 w-1/2 bg-[var(--color-bg-tertiary)] animate-pulse rounded" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" className="mx-auto mb-4 text-[var(--color-text-tertiary)]">
              <path d="M24 6l18 12v12L24 42 6 30V18z" stroke="currentColor" strokeWidth="2" />
              <path d="M6 18l18 12 18-12M24 42V30" stroke="currentColor" strokeWidth="2" />
            </svg>
            <p className="text-[var(--color-text-secondary)]">Aucune capacité installée</p>
            <p className="text-sm text-[var(--color-text-tertiary)] mt-1">
              Explorez le store pour découvrir des capacités.
            </p>
            <Button variant="primary" size="sm" className="mt-4" onClick={() => navigate("/store")}>
              Explorer le store
            </Button>
          </div>
        ) : (
          <motion.div {...listStagger} className="space-y-3">
            {filtered.map((cap) => (
              <InstalledCard
                key={cap.id}
                capability={cap}
                onUninstall={() => {}}
                onUpdate={() => {}}
                onToggle={() => {}}
              />
            ))}
          </motion.div>
        )}
      </motion.div>
    </TooltipProvider>
  );
}
