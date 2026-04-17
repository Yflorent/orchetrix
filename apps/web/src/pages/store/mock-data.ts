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

const authors = [
  { id: "o1", name: "Orchestrix Labs", icon: "🏢" },
  { id: "o2", name: "DevTools Co", icon: "⚙️" },
  { id: "o3", name: "SecureOps", icon: "🛡" },
  { id: "o4", name: "DataFlow Inc", icon: "🌊" },
  { id: "o5", name: "AI Research Lab", icon: "🧠" },
  { id: "o6", name: "CloudNative", icon: "☁️" },
  { id: "o7", name: "Communauté Open-Source", icon: null },
];

const listings: Omit<MarketplaceListingItem, "id" | "capaciteId" | "isInstalled" | "updatedAt" | "publishedAt">[] = [
  {
    title: "TypeScript Analyzer",
    slug: "typescript-analyzer",
    shortDescription: "Analyse statique avancée du code TypeScript avec suggestions de refactoring automatiques.",
    longDescription: "Analyse en profondeur votre codebase TypeScript pour identifier les anti-patterns, les problèmes de performance et les opportunités de refactoring. Intègre les dernières règles ESLint et les meilleures pratiques de la communauté.",
    category: "development",
    tags: ["typescript", "linting", "refactoring"],
    icon: "🔍",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "2.4.1",
    author: authors[0]!,
    installCount: 12453,
    avgRating: 4.7,
    ratingCount: 342,
    isFeatured: true,
  },
  {
    title: "E2E Test Generator",
    slug: "e2e-test-generator",
    shortDescription: "Génère automatiquement des tests end-to-end Playwright à partir de user stories.",
    longDescription: null,
    category: "testing",
    tags: ["playwright", "e2e", "automation"],
    icon: "🎭",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "freemium",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.8.0",
    author: authors[1]!,
    installCount: 8920,
    avgRating: 4.5,
    ratingCount: 189,
    isFeatured: true,
  },
  {
    title: "Docker Compose Builder",
    slug: "docker-compose-builder",
    shortDescription: "Crée et optimise vos fichiers Docker Compose avec détection automatique des services.",
    longDescription: null,
    category: "devops",
    tags: ["docker", "containers", "infrastructure"],
    icon: "🐳",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "3.1.2",
    author: authors[5]!,
    installCount: 15678,
    avgRating: 4.8,
    ratingCount: 567,
    isFeatured: true,
  },
  {
    title: "Vulnerability Scanner",
    slug: "vulnerability-scanner",
    shortDescription: "Scan de sécurité automatisé avec détection OWASP Top 10 et remédiation guidée.",
    longDescription: null,
    category: "security",
    tags: ["owasp", "scanning", "compliance"],
    icon: "🛡",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "paid",
    priceCents: 2900,
    currency: "EUR",
    status: "published",
    version: "4.0.0",
    author: authors[2]!,
    installCount: 6234,
    avgRating: 4.6,
    ratingCount: 198,
    isFeatured: false,
  },
  {
    title: "Data Pipeline Designer",
    slug: "data-pipeline-designer",
    shortDescription: "Conception visuelle de pipelines de données avec connecteurs pré-configurés.",
    longDescription: null,
    category: "data",
    tags: ["etl", "pipeline", "transformation"],
    icon: "🔄",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "enterprise",
    priceCents: 9900,
    currency: "EUR",
    status: "published",
    version: "2.0.3",
    author: authors[3]!,
    installCount: 3456,
    avgRating: 4.3,
    ratingCount: 87,
    isFeatured: false,
  },
  {
    title: "Slack Notifier Pro",
    slug: "slack-notifier-pro",
    shortDescription: "Notifications Slack enrichies avec threads, réactions et rapports de missions.",
    longDescription: null,
    category: "communication",
    tags: ["slack", "notifications", "webhooks"],
    icon: "📢",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "freemium",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.5.0",
    author: authors[6]!,
    installCount: 9876,
    avgRating: 4.2,
    ratingCount: 234,
    isFeatured: false,
  },
  {
    title: "Figma Bridge",
    slug: "figma-bridge",
    shortDescription: "Synchronise les design tokens et composants entre Figma et votre codebase.",
    longDescription: null,
    category: "design",
    tags: ["figma", "design-tokens", "sync"],
    icon: "🎨",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "paid",
    priceCents: 1900,
    currency: "EUR",
    status: "published",
    version: "2.2.0",
    author: authors[1]!,
    installCount: 5432,
    avgRating: 4.4,
    ratingCount: 156,
    isFeatured: true,
  },
  {
    title: "Metrics Dashboard Builder",
    slug: "metrics-dashboard-builder",
    shortDescription: "Crée des dashboards de métriques personnalisés avec agrégation temps réel.",
    longDescription: null,
    category: "analytics",
    tags: ["metrics", "dashboard", "monitoring"],
    icon: "📊",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.3.0",
    author: authors[0]!,
    installCount: 7654,
    avgRating: 4.1,
    ratingCount: 145,
    isFeatured: false,
  },
  {
    title: "GPT Code Reviewer",
    slug: "gpt-code-reviewer",
    shortDescription: "Revue de code automatisée par IA avec suggestions contextuelles et scoring qualité.",
    longDescription: null,
    category: "ai",
    tags: ["gpt", "code-review", "quality"],
    icon: "🤖",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "freemium",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "3.0.1",
    author: authors[4]!,
    installCount: 18234,
    avgRating: 4.9,
    ratingCount: 789,
    isFeatured: true,
  },
  {
    title: "GitHub Actions Toolkit",
    slug: "github-actions-toolkit",
    shortDescription: "Bibliothèque de workflows GitHub Actions pré-configurés et optimisés.",
    longDescription: null,
    category: "integration",
    tags: ["github", "ci-cd", "automation"],
    icon: "⚡",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "2.1.0",
    author: authors[5]!,
    installCount: 11234,
    avgRating: 4.6,
    ratingCount: 432,
    isFeatured: false,
  },
  {
    title: "API Schema Validator",
    slug: "api-schema-validator",
    shortDescription: "Validation automatique des schémas OpenAPI/Swagger avec détection de breaking changes.",
    longDescription: null,
    category: "development",
    tags: ["openapi", "swagger", "validation"],
    icon: "✅",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.9.2",
    author: authors[6]!,
    installCount: 6789,
    avgRating: 4.3,
    ratingCount: 167,
    isFeatured: false,
  },
  {
    title: "Load Test Runner",
    slug: "load-test-runner",
    shortDescription: "Tests de charge distribués avec rapports détaillés et détection automatique de goulots.",
    longDescription: null,
    category: "testing",
    tags: ["performance", "load-testing", "k6"],
    icon: "⚡",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "paid",
    priceCents: 3900,
    currency: "EUR",
    status: "published",
    version: "1.2.0",
    author: authors[2]!,
    installCount: 4321,
    avgRating: 4.5,
    ratingCount: 98,
    isFeatured: false,
  },
  {
    title: "Kubernetes Operator",
    slug: "kubernetes-operator",
    shortDescription: "Déploiement et scaling automatique de vos agents sur clusters Kubernetes.",
    longDescription: null,
    category: "devops",
    tags: ["kubernetes", "scaling", "orchestration"],
    icon: "☸",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "enterprise",
    priceCents: 14900,
    currency: "EUR",
    status: "published",
    version: "1.0.0",
    author: authors[5]!,
    installCount: 2345,
    avgRating: 4.7,
    ratingCount: 56,
    isFeatured: false,
  },
  {
    title: "Secret Manager",
    slug: "secret-manager",
    shortDescription: "Gestion centralisée des secrets avec rotation automatique et audit trail.",
    longDescription: null,
    category: "security",
    tags: ["secrets", "vault", "encryption"],
    icon: "🔐",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "freemium",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "2.3.1",
    author: authors[2]!,
    installCount: 8765,
    avgRating: 4.8,
    ratingCount: 321,
    isFeatured: true,
  },
  {
    title: "SQL Query Optimizer",
    slug: "sql-query-optimizer",
    shortDescription: "Analyse et optimise automatiquement vos requêtes SQL avec suggestions d'index.",
    longDescription: null,
    category: "data",
    tags: ["sql", "optimization", "performance"],
    icon: "🗃",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.7.0",
    author: authors[3]!,
    installCount: 5678,
    avgRating: 4.4,
    ratingCount: 123,
    isFeatured: false,
  },
  {
    title: "Prompt Engineering Suite",
    slug: "prompt-engineering-suite",
    shortDescription: "Outils avancés de création, test et optimisation de prompts pour agents IA.",
    longDescription: null,
    category: "ai",
    tags: ["prompts", "llm", "optimization"],
    icon: "✨",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "paid",
    priceCents: 4900,
    currency: "EUR",
    status: "published",
    version: "1.1.0",
    author: authors[4]!,
    installCount: 13456,
    avgRating: 4.8,
    ratingCount: 456,
    isFeatured: true,
  },
  {
    title: "Discord Bot Framework",
    slug: "discord-bot-framework",
    shortDescription: "Framework complet pour bots Discord avec commandes, events et interactions.",
    longDescription: null,
    category: "communication",
    tags: ["discord", "bot", "interactions"],
    icon: "🎮",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.4.2",
    author: authors[6]!,
    installCount: 7890,
    avgRating: 4.0,
    ratingCount: 210,
    isFeatured: false,
  },
  {
    title: "Accessibility Checker",
    slug: "accessibility-checker",
    shortDescription: "Audit d'accessibilité WCAG 2.1 automatisé avec rapports détaillés et corrections suggérées.",
    longDescription: null,
    category: "design",
    tags: ["a11y", "wcag", "accessibility"],
    icon: "♿",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "free",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "2.0.0",
    author: authors[0]!,
    installCount: 4567,
    avgRating: 4.5,
    ratingCount: 134,
    isFeatured: false,
  },
  {
    title: "Webhook Relay",
    slug: "webhook-relay",
    shortDescription: "Routage intelligent de webhooks avec transformation, retry et monitoring.",
    longDescription: null,
    category: "integration",
    tags: ["webhooks", "routing", "middleware"],
    icon: "🔀",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "freemium",
    priceCents: 0,
    currency: "EUR",
    status: "published",
    version: "1.6.0",
    author: authors[1]!,
    installCount: 6543,
    avgRating: 4.2,
    ratingCount: 178,
    isFeatured: false,
  },
  {
    title: "Error Tracking Agent",
    slug: "error-tracking-agent",
    shortDescription: "Détection et regroupement intelligent des erreurs avec assignation automatique aux agents.",
    longDescription: null,
    category: "analytics",
    tags: ["errors", "tracking", "alerting"],
    icon: "🐛",
    bannerUrl: null,
    screenshotUrls: [],
    pricingModel: "paid",
    priceCents: 2400,
    currency: "EUR",
    status: "published",
    version: "1.0.5",
    author: authors[0]!,
    installCount: 3210,
    avgRating: 4.6,
    ratingCount: 87,
    isFeatured: false,
  },
];

function generateDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

const installedSlugs = new Set([
  "typescript-analyzer",
  "docker-compose-builder",
  "gpt-code-reviewer",
  "github-actions-toolkit",
  "secret-manager",
]);

export function generateMockListings(): MarketplaceListingItem[] {
  return listings.map((l) => ({
    ...l,
    id: crypto.randomUUID(),
    capaciteId: crypto.randomUUID(),
    isInstalled: installedSlugs.has(l.slug),
    publishedAt: generateDate(Math.floor(Math.random() * 90) + 10),
    updatedAt: generateDate(Math.floor(Math.random() * 15)),
  }));
}

const mockAgents = [
  { id: "a1", name: "Claude Dev" },
  { id: "a2", name: "Sophie QA" },
  { id: "a3", name: "Alex Design" },
  { id: "a4", name: "Karim Backend" },
];

export function generateMockInstalled(allListings: MarketplaceListingItem[]): InstalledCapability[] {
  return allListings
    .filter((l) => l.isInstalled)
    .map((l) => {
      const hasUpdate = Math.random() > 0.6;
      const agentCount = 1 + Math.floor(Math.random() * 3);
      const shuffled = [...mockAgents].sort(() => Math.random() - 0.5);
      return {
        id: crypto.randomUUID(),
        listing: l,
        installedVersion: hasUpdate ? "1.0.0" : l.version,
        latestVersion: l.version,
        autoUpdate: Math.random() > 0.3,
        status: hasUpdate ? "update_available" as const : "active" as const,
        assignedAgents: shuffled.slice(0, agentCount),
        installedAt: generateDate(Math.floor(Math.random() * 60) + 5),
      };
    });
}

export const ALL_TAGS = [
  "typescript", "linting", "refactoring", "playwright", "e2e", "automation",
  "docker", "containers", "infrastructure", "owasp", "scanning", "compliance",
  "etl", "pipeline", "transformation", "slack", "notifications", "webhooks",
  "figma", "design-tokens", "sync", "metrics", "dashboard", "monitoring",
  "gpt", "code-review", "quality", "github", "ci-cd", "openapi", "swagger",
  "validation", "performance", "load-testing", "k6", "kubernetes", "scaling",
  "orchestration", "secrets", "vault", "encryption", "sql", "optimization",
  "prompts", "llm", "discord", "bot", "interactions", "a11y", "wcag",
  "accessibility", "routing", "middleware", "errors", "tracking", "alerting",
];
