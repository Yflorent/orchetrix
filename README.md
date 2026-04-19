# Orchestrix

Plateforme d'orchestration visuelle pour équipes d'agents IA. Orchestrix rend la gestion d'agents autonomes accessible, intuitive et puissante pour tous.

## Pourquoi Orchestrix ?

Les plateformes existantes (Paperclip, CrewAI, AutoGen, LangGraph) sont soit orientées configuration, soit purement code. Orchestrix comble ce fossé avec :

- **Interfaces visuelles riches** — Organigramme interactif, Kanban, Gantt, graphe de dépendances, heatmap d'activité
- **Templates prêts à l'emploi** — Démarrez en 2 minutes avec Startup (3-5 agents), Agence (8-12) ou Enterprise (15-30+)
- **Analytics avancés** — KPIs par agent/projet/organisation, métriques time-series, alertes intelligentes
- **Base de connaissance partagée** — Recherche sémantique (pgvector) pour capitaliser sur le travail des agents
- **Collaboration humain-IA native** — Co-édition temps réel, mentions, notifications multi-canal
- **Gouvernance entreprise** — RBAC granulaire, SSO SAML/OIDC, audit trail, sandbox
- **Marketplace** — Capacités et templates communautaires dès le jour 1
- **Terminologie intuitive** — Organisation, Mission, Pulse, Capacité... des concepts métier, pas techniques

## Terminologie

| Orchestrix | Remplace | Description |
|------------|----------|-------------|
| **Organisation** | Company | Entité racine (tenant) |
| **Conseil** | Board | Groupe d'administrateurs humains |
| **Pulse** | Heartbeat | Cycle d'exécution d'un agent |
| **Mission** | Issue/Task | Unité de travail assignable |
| **Prise en charge** | Checkout | Verrouillage atomique d'une mission |
| **Capacité** | Skill | Compétence installable sur un agent |
| **Objectif** | Goal | But stratégique mesurable |
| **Agent** | Agent | Entité IA autonome exécutant des missions |

## Stack Technique

| Couche | Technologies |
|--------|-------------|
| **Frontend** | React 19, Vite 6, Tailwind CSS 4, Radix UI, Framer Motion |
| **Backend** | Express 5, TypeScript strict, Socket.io |
| **Base de données** | PostgreSQL 17 + TimescaleDB + pgvector |
| **ORM** | Drizzle ORM + drizzle-kit |
| **Cache / Temps réel** | Redis 7, Socket.io |
| **Workers** | BullMQ (Pulse, Notifications, Analytics, Cleanup) |
| **State Management** | TanStack React Query v5 + Zustand v5 |
| **Build** | pnpm workspaces + Turborepo |
| **Design System** | @orchestrix/ui (Radix primitives + Tailwind tokens) |

## Structure Monorepo

```
orchestrix/
├── packages/
│   ├── shared/          # @orchestrix/shared — Types, schémas Zod, constantes
│   ├── db/              # @orchestrix/db — Schéma Drizzle, migrations, seeds
│   ├── api/             # @orchestrix/api — Express 5, routes, services, workers
│   ├── web/             # @orchestrix/web — React SPA, routes, features
│   └── design-system/   # @orchestrix/ui — Design tokens, primitives Radix, animations
├── docs/
│   ├── architecture/    # ADRs et documentation technique
│   ├── product/         # Vision produit et exigences
│   └── business/        # Business plan et stratégie GTM
├── design/
│   └── wireframes/      # Wireframes HTML interactifs (10 écrans)
├── docker/              # Dockerfiles et docker-compose
└── infra/               # Kubernetes et monitoring
```

## Démarrage Rapide

### Prérequis

- **Node.js** >= 20
- **pnpm** >= 9
- **Docker** (optionnel, pour PostgreSQL + Redis en production)

### Installation

```bash
git clone https://github.com/votre-org/orchestrix.git
cd orchestrix
pnpm install
```

### Développement

```bash
# Lancer tout l'environnement (API + Web + DB PGlite)
pnpm dev

# Lancer uniquement l'API
pnpm --filter @orchestrix/api dev

# Lancer uniquement le frontend
pnpm --filter @orchestrix/web dev

# Générer les migrations
pnpm --filter @orchestrix/db generate

# Appliquer les migrations
pnpm --filter @orchestrix/db migrate
```

### Build

```bash
# Build tous les packages (avec cache Turborepo)
pnpm build

# Lint et vérification de types
pnpm lint
pnpm typecheck

# Tests
pnpm test
```

### Docker

```bash
docker compose -f docker/docker-compose.yml up -d
```

## Templates d'Organisation

### Startup (3-5 agents)
Pour freelances et fondateurs solo. Gouvernance légère, budget serré, focus MVP.
```
CEO
 ├── Full-Stack Dev
 ├── UX Designer
 └── QA Tester (optionnel)
```

### Agence (8-12 agents)
Pour agences digitales. Multi-projets, gestion client, suivi budgétaire par projet.
```
Director
 ├── Chef de Projet A
 │   ├── Frontend Dev
 │   ├── Backend Dev
 │   └── Designer
 └── Chef de Projet B
     ├── Mobile Dev
     ├── Data Dev
     └── UI Designer
```

### Enterprise (15-30+ agents)
Pour grandes équipes. RBAC granulaire, approbations multi-niveaux, conformité.
```
CEO
 ├── CTO
 │   ├── Dir. Engineering
 │   │   ├── Manager Backend (+ ICs)
 │   │   └── Manager Frontend (+ ICs)
 │   └── Dir. Data (+ ICs)
 └── VP Product
     └── Dir. Design (+ ICs)
```

## Architecture Decision Records

Les décisions techniques clés sont documentées en ADRs dans [`docs/architecture/adrs/`](docs/architecture/adrs/) :

| # | Décision | Statut |
|---|----------|--------|
| [001](docs/architecture/adrs/001-monorepo-pnpm.md) | Monorepo pnpm Workspaces + Turborepo | Accepté |
| [002](docs/architecture/adrs/002-drizzle-orm.md) | Drizzle ORM + PGlite | Accepté |
| [003](docs/architecture/adrs/003-express5-over-alternatives.md) | Express 5 pour le backend HTTP | Accepté |
| [004](docs/architecture/adrs/004-radix-ui-tailwind-framer.md) | Radix UI + Tailwind CSS 4 + Framer Motion | Accepté |
| [005](docs/architecture/adrs/005-timescaledb-analytics.md) | TimescaleDB pour métriques et analytics | Accepté |
| [006](docs/architecture/adrs/006-pgvector-knowledge-base.md) | pgvector pour la knowledge base | Accepté |
| [007](docs/architecture/adrs/007-zustand-tanstack-query.md) | Zustand + TanStack React Query | Accepté |
| [008](docs/architecture/adrs/008-terminologie-orchestrix.md) | Terminologie métier Orchestrix | Accepté |

## Documentation

- **Architecture** — [`docs/architecture/`](docs/architecture/) : architecture système, frontend, backend, base de données, temps réel, analytics, sécurité, infrastructure
- **Produit** — [`docs/product/vision.md`](docs/product/vision.md) : vision et positionnement ; [`docs/product/requirements.md`](docs/product/requirements.md) : exigences fonctionnelles et non-fonctionnelles
- **Business** — [`docs/business/business-plan.md`](docs/business/business-plan.md) : modèle Open Core, projections financières, stratégie GTM
- **Wireframes** — [`design/wireframes/`](design/wireframes/) : 10 écrans interactifs (onboarding, dashboard, Kanban, Gantt, organigramme, heatmap, dépendances, notifications, profil agent, détail mission)

## Security & Deployment

### Environment Variables

Copy the example env files and fill in real values:

```bash
cp apps/api/.env.example apps/api/.env
cp packages/db/.env.example packages/db/.env
```

**Required secrets** (generate each with `openssl rand -hex 32`):

| Variable | Purpose |
|----------|---------|
| `JWT_SECRET` | Signs authentication tokens |
| `VAULT_ROOT_KEY` | Encrypts integration credentials at rest |
| `EMAIL_UNSUBSCRIBE_SECRET` | Signs email unsubscribe links |
| `INTEGRATIONS_STATE_SECRET` | Signs OAuth state parameters |

These secrets have insecure dev defaults that will cause a hard exit in `NODE_ENV=production`.

### Docker Setup

```bash
# Start Postgres 17 + Redis
docker compose -f docker/docker-compose.yml up -d

# Run migrations against Postgres
DB_MODE=postgres DATABASE_URL=postgresql://orchestrix:orchestrix_dev@localhost:5432/orchestrix \
  pnpm --filter @orchestrix/db db:migrate
```

### Kubernetes Deployment

K8s manifests are in `k8s/`. Before deploying:

1. Create secrets from `k8s/secret.yaml` — replace all placeholder values
2. Review `k8s/configmap.yaml` for environment-specific settings
3. Apply in order: namespace, secrets, configmap, deployments, services

### Database Setup

| Mode | Use Case | Config |
|------|----------|--------|
| **PGlite** | Local dev, no Docker needed | `DB_MODE=pglite` |
| **PostgreSQL 17** | Staging / Production | `DB_MODE=postgres` + `DATABASE_URL` |

PostgreSQL requires the **pgvector** extension for the knowledge base. The `pgvector/pgvector:pg17` Docker image includes it. For managed Postgres, run `CREATE EXTENSION IF NOT EXISTS vector;` manually.

### Secret Rotation

1. Generate a new value: `openssl rand -hex 32`
2. Update the secret in your deployment (K8s secret, `.env`, or vault)
3. Restart the API — there is no graceful rotation; active JWTs signed with the old secret will be invalidated
4. For `VAULT_ROOT_KEY`: re-encrypt stored credentials before rotating (data loss otherwise)

## Contribuer

Voir [CONTRIBUTING.md](CONTRIBUTING.md) pour les guidelines de contribution.

## Licence

À définir.
