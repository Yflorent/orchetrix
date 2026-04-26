export type ListingStatus = "published" | "draft" | "review" | "deprecated";
export type PricingModel = "free" | "freemium" | "paid" | "enterprise";
export type CapabilityCategory =
  | "development"
  | "testing"
  | "devops"
  | "security"
  | "data"
  | "communication"
  | "design"
  | "analytics"
  | "ai"
  | "integration";

export interface MarketplaceListingItem {
  id: string;
  capaciteId: string;
  title: string;
  slug: string;
  shortDescription: string;
  longDescription: string | null;
  category: CapabilityCategory;
  tags: string[];
  icon: string;
  bannerUrl: string | null;
  screenshotUrls: string[];
  pricingModel: PricingModel;
  priceCents: number;
  currency: string;
  status: ListingStatus;
  version: string;
  author: { id: string; name: string; icon: string | null };
  installCount: number;
  avgRating: number | null;
  ratingCount: number;
  isFeatured: boolean;
  isInstalled: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface InstalledCapability {
  id: string;
  listing: MarketplaceListingItem;
  installedVersion: string;
  latestVersion: string;
  autoUpdate: boolean;
  status: "active" | "disabled" | "update_available";
  assignedAgents: { id: string; name: string }[];
  installedAt: string;
}

export interface StoreFilters {
  search?: string;
  categories?: CapabilityCategory[];
  pricing?: PricingModel[];
  minRating?: number;
  tags?: string[];
  featured?: boolean;
}

export interface StoreSortField {
  field: "popularity" | "rating" | "newest" | "name";
  direction: "asc" | "desc";
}

export const CATEGORY_LABELS: Record<CapabilityCategory, string> = {
  development: "Développement",
  testing: "Tests & QA",
  devops: "DevOps",
  security: "Sécurité",
  data: "Données",
  communication: "Communication",
  design: "Design",
  analytics: "Analytics",
  ai: "Intelligence Artificielle",
  integration: "Intégrations",
};

export const CATEGORY_ICONS: Record<CapabilityCategory, string> = {
  development: "🛠",
  testing: "🧪",
  devops: "🚀",
  security: "🔒",
  data: "📊",
  communication: "💬",
  design: "🎨",
  analytics: "📈",
  ai: "🤖",
  integration: "🔗",
};

export const PRICING_LABELS: Record<PricingModel, string> = {
  free: "Gratuit",
  freemium: "Freemium",
  paid: "Payant",
  enterprise: "Entreprise",
};

export const PRICING_COLORS: Record<PricingModel, string> = {
  free: "bg-emerald-100 text-emerald-800",
  freemium: "bg-blue-100 text-blue-800",
  paid: "bg-amber-100 text-amber-800",
  enterprise: "bg-purple-100 text-purple-800",
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  published: "Publié",
  draft: "Brouillon",
  review: "En revue",
  deprecated: "Déprécié",
};
