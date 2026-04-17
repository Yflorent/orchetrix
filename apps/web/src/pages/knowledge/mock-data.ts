export type KnowledgeDocumentStatus = "pending" | "indexed" | "archived" | "failed";
export type KnowledgeSourceType = "manual" | "url" | "upload" | "generated";

export interface KnowledgeTag {
  id: string;
  name: string;
  slug: string;
  color: string;
  description: string | null;
  documentCount: number;
}

export interface KnowledgeDocumentItem {
  id: string;
  title: string;
  slug: string;
  sourceType: KnowledgeSourceType;
  sourceUrl: string | null;
  mimeType: string | null;
  summary: string | null;
  content: string | null;
  language: string;
  status: KnowledgeDocumentStatus;
  chunkCount: number;
  embeddingModel: string | null;
  indexedAt: string | null;
  tags: KnowledgeTag[];
  createdByAgent: { id: string; name: string } | null;
  relatedDocuments: { id: string; title: string; weight: number }[];
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeFilters {
  status?: KnowledgeDocumentStatus[];
  sourceType?: KnowledgeSourceType[];
  tags?: string[];
  search?: string;
  language?: string;
}

export interface KnowledgeSortField {
  field: "title" | "createdAt" | "updatedAt" | "status";
  direction: "asc" | "desc";
}

const agents = [
  { id: "a1", name: "Claude Dev" },
  { id: "a2", name: "Sophie QA" },
  { id: "a3", name: "Alex Design" },
  { id: "a4", name: "Karim Backend" },
  { id: "a5", name: "Nina Ops" },
];

export const mockTags: KnowledgeTag[] = [
  { id: "t1", name: "API", slug: "api", color: "#6366f1", description: "Documentation API", documentCount: 12 },
  { id: "t2", name: "Architecture", slug: "architecture", color: "#059669", description: "Décisions d'architecture", documentCount: 8 },
  { id: "t3", name: "Onboarding", slug: "onboarding", color: "#d97706", description: "Guides d'intégration", documentCount: 5 },
  { id: "t4", name: "Sécurité", slug: "securite", color: "#dc2626", description: "Politiques de sécurité", documentCount: 6 },
  { id: "t5", name: "DevOps", slug: "devops", color: "#2563eb", description: "Infrastructure et CI/CD", documentCount: 9 },
  { id: "t6", name: "Frontend", slug: "frontend", color: "#da77f2", description: "Composants et patterns UI", documentCount: 11 },
  { id: "t7", name: "Backend", slug: "backend", color: "#0ea5e9", description: "Services et middlewares", documentCount: 7 },
  { id: "t8", name: "Database", slug: "database", color: "#f59e0b", description: "Schémas et migrations", documentCount: 4 },
];

const titles = [
  "Guide d'architecture microservices",
  "Politique de sécurité des API",
  "Standards de code TypeScript",
  "Guide de déploiement Kubernetes",
  "Documentation API REST v2",
  "Procédure d'onboarding développeur",
  "Schema de base de données - Relations",
  "Guide des composants React",
  "Architecture événementielle (Event Sourcing)",
  "Stratégie de cache Redis",
  "Pipeline CI/CD - Configuration GitLab",
  "Gestion des erreurs et logging",
  "Guide de contribution open-source",
  "Politique RGPD et données personnelles",
  "Patterns de tests E2E avec Playwright",
  "Configuration Terraform Infrastructure",
  "Guide d'optimisation des requêtes SQL",
  "Standards d'accessibilité WCAG 2.1",
  "Architecture du moteur de notifications",
  "Documentation WebSocket temps réel",
  "Guide de migration base de données",
  "Patterns de design system (Tokens)",
  "Procédure de réponse aux incidents",
  "Gestion des secrets et variables d'environnement",
  "Guide d'intégration OAuth2 / OIDC",
  "Documentation du système de permissions RBAC",
  "Architecture du moteur de recherche sémantique",
  "Guide des bonnes pratiques Docker",
  "Standards de monitoring et alerting",
  "Documentation API GraphQL Federation",
];

const summaries = [
  "Vue d'ensemble de l'architecture distribuée avec communication inter-services via gRPC et événements.",
  "Définit les règles d'authentification, autorisation et protection des endpoints API.",
  "Conventions de code, patterns recommandés et anti-patterns à éviter en TypeScript strict.",
  "Procédure complète de déploiement sur cluster K8s avec rolling updates et rollback.",
  "Référence complète des endpoints REST v2 avec exemples et codes d'erreur.",
  "Checklist et guide pas-à-pas pour l'intégration d'un nouveau développeur dans l'équipe.",
  "Diagramme entité-relation avec cardinalités, index et contraintes de la base principale.",
  "Catalogue des composants UI réutilisables avec props, variants et exemples d'utilisation.",
  "Implémentation du pattern event sourcing avec CQRS pour la traçabilité complète.",
  "Configuration et patterns d'utilisation du cache Redis pour sessions et données fréquentes.",
  "Configuration des stages de pipeline: lint, test, build, deploy avec cache et artifacts.",
  "Standards de gestion d'erreurs avec codes structurés et intégration des logs centralisés.",
  "Guide pour contribuer au projet: branches, commits, reviews et processus de release.",
  "Procédures de conformité RGPD: collecte, stockage, suppression des données personnelles.",
  "Configuration et patterns de tests end-to-end avec Playwright et fixtures réutilisables.",
];

const contents = [
  `# Architecture Microservices\n\n## Vue d'ensemble\n\nNotre architecture est basée sur des microservices communicant via **gRPC** pour les appels synchrones et **Apache Kafka** pour les événements asynchrones.\n\n## Services principaux\n\n- **auth-service**: Authentification et gestion des tokens\n- **mission-service**: CRUD et workflow des missions\n- **agent-service**: Gestion du cycle de vie des agents\n- **notification-service**: Routage multi-canal des notifications\n\n## Communication\n\n\`\`\`\nClient → API Gateway → Service A → Service B (gRPC)\n                                  → Kafka → Service C (async)\n\`\`\`\n\n## Résilience\n\nChaque service implémente:\n- Circuit breaker (Hystrix pattern)\n- Retry avec backoff exponentiel\n- Health checks et readiness probes`,

  `# Politique de Sécurité API\n\n## Authentification\n\nTous les endpoints nécessitent un JWT valide dans le header \`Authorization: Bearer <token>\`.\n\n## Rate Limiting\n\n| Tier | Requêtes/min | Burst |\n|------|-------------|-------|\n| Free | 60 | 10 |\n| Pro | 600 | 50 |\n| Enterprise | 6000 | 200 |\n\n## Validation\n\n- Toutes les entrées sont validées via Zod\n- Sanitization automatique des strings\n- Protection CSRF sur les mutations\n\n## Chiffrement\n\n- TLS 1.3 obligatoire\n- Données sensibles chiffrées au repos (AES-256-GCM)\n- Rotation automatique des clés tous les 90 jours`,

  `# Standards TypeScript\n\n## Configuration\n\n\`\`\`json\n{\n  "compilerOptions": {\n    "strict": true,\n    "noUncheckedIndexedAccess": true,\n    "exactOptionalPropertyTypes": true\n  }\n}\n\`\`\`\n\n## Conventions\n\n- Préférer \`interface\` à \`type\` pour les objets\n- Utiliser \`as const\` pour les littéraux\n- Pas de \`any\` — utiliser \`unknown\` + type guards\n- Nommage: PascalCase pour types, camelCase pour variables`,
];

const mimeTypes = ["text/markdown", "text/plain", "application/pdf", "text/html", "application/json"];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] as T;
}

function pickTags(): KnowledgeTag[] {
  const count = 1 + Math.floor(Math.random() * 3);
  const shuffled = [...mockTags].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

function generateDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

const statuses: KnowledgeDocumentStatus[] = ["pending", "indexed", "indexed", "indexed", "archived", "failed"];
const sourceTypes: KnowledgeSourceType[] = ["manual", "manual", "url", "upload", "generated"];

export function generateMockDocuments(count: number = 30): KnowledgeDocumentItem[] {
  const docs = Array.from({ length: count }, (_, i) => {
    const agent = Math.random() > 0.3 ? pick(agents) : null;
    const status = pick(statuses);
    const tags = pickTags();
    return {
      id: crypto.randomUUID(),
      title: titles[i % titles.length] ?? `Document ${i + 1}`,
      slug: `doc-${i + 1}`,
      sourceType: pick(sourceTypes),
      sourceUrl: Math.random() > 0.6 ? `https://docs.example.com/page-${i}` : null,
      mimeType: pick(mimeTypes),
      summary: summaries[i % summaries.length] ?? null,
      content: contents[i % contents.length] ?? null,
      language: "fr",
      status,
      chunkCount: status === "indexed" ? Math.floor(Math.random() * 20) + 1 : 0,
      embeddingModel: status === "indexed" ? "text-embedding-3-small" : null,
      indexedAt: status === "indexed" ? generateDate(Math.floor(Math.random() * 5)) : null,
      tags,
      createdByAgent: agent,
      relatedDocuments: [] as { id: string; title: string; weight: number }[],
      createdAt: generateDate(Math.floor(Math.random() * 60) + 5),
      updatedAt: generateDate(Math.floor(Math.random() * 10)),
    };
  });

  for (const doc of docs) {
    const others = docs.filter((d) => d.id !== doc.id);
    const relCount = Math.floor(Math.random() * 4);
    const shuffled = [...others].sort(() => Math.random() - 0.5);
    doc.relatedDocuments = shuffled.slice(0, relCount).map((d) => ({
      id: d.id,
      title: d.title,
      weight: Math.round((0.3 + Math.random() * 0.7) * 100) / 100,
    }));
  }

  return docs;
}

export const STATUS_LABELS: Record<KnowledgeDocumentStatus, string> = {
  pending: "En attente",
  indexed: "Indexé",
  archived: "Archivé",
  failed: "Échec",
};

export const SOURCE_TYPE_LABELS: Record<KnowledgeSourceType, string> = {
  manual: "Manuel",
  url: "URL",
  upload: "Upload",
  generated: "Généré",
};

export const STATUS_COLORS: Record<KnowledgeDocumentStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  indexed: "bg-emerald-100 text-emerald-800",
  archived: "bg-gray-100 text-gray-700",
  failed: "bg-red-100 text-red-800",
};

export const SOURCE_TYPE_ICONS: Record<KnowledgeSourceType, string> = {
  manual: "M",
  url: "U",
  upload: "F",
  generated: "G",
};
