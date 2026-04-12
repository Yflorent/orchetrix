# Orchestrix - Architecture Globale

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

Orchestrix est une plateforme d'orchestration d'agents IA conçue pour supplanter les solutions existantes grâce à des interfaces visuelles avancées, des concepts repensés et une architecture modulaire.

### 1.1 Principes Architecturaux

| Principe | Description |
|----------|-------------|
| **Monorepo** | Un seul dépôt pnpm workspaces pour cohérence et partage de code |
| **Separation of Concerns** | Packages distincts: API, frontend, shared, DB, workers |
| **Type-Safety** | TypeScript strict de bout en bout, schémas Zod partagés |
| **Event-Driven** | Architecture événementielle pour découplage et temps réel |
| **Multi-Tenant** | Isolation par organisation dès la conception |
| **Offline-First** | PWA avec mode dégradé et synchronisation |

### 1.2 Glossaire Orchestrix

| Concept | Description |
|---------|-------------|
| **Organisation** | Entité racine (remplace "Company") |
| **Conseil** | Groupe d'administrateurs humains (remplace "Board") |
| **Pulse** | Cycle d'exécution d'un agent (remplace "Heartbeat") |
| **Mission** | Unité de travail assignable (remplace "Issue/Task") |
| **Prise en charge** | Verrouillage atomique d'une mission (remplace "Checkout") |
| **Capacité** | Compétence installable sur un agent (remplace "Skill") |
| **Objectif** | But stratégique mesurable (remplace "Goal") |
| **Agent** | Entité IA autonome exécutant des missions |

---

## 2. Architecture Monorepo

```
orchestrix/
├── package.json                 # Root workspace config
├── pnpm-workspace.yaml
├── turbo.json                   # Turborepo pipeline config
├── tsconfig.base.json           # Shared TS config
├── .github/
│   └── workflows/
│       ├── ci.yml               # Lint, test, build
│       └── deploy-preview.yml   # Preview deployments
├── packages/
│   ├── shared/                  # @orchestrix/shared
│   │   ├── src/
│   │   │   ├── types/           # Domain types (Organisation, Agent, Mission...)
│   │   │   ├── schemas/         # Zod validation schemas
│   │   │   ├── constants/       # Shared constants, enums
│   │   │   └── utils/           # Pure utility functions
│   │   └── package.json
│   ├── db/                      # @orchestrix/db
│   │   ├── src/
│   │   │   ├── schema/          # Drizzle schema definitions
│   │   │   ├── migrations/      # SQL migrations
│   │   │   ├── seeds/           # Seed data (org templates)
│   │   │   └── client.ts        # DB client factory
│   │   └── package.json
│   ├── api/                     # @orchestrix/api
│   │   ├── src/
│   │   │   ├── routes/          # Express route handlers
│   │   │   ├── middleware/       # Auth, validation, error handling
│   │   │   ├── services/        # Business logic layer
│   │   │   ├── adapters/        # Agent adapter implementations
│   │   │   ├── events/          # Event emitters & handlers
│   │   │   ├── workers/         # Background job processors
│   │   │   └── server.ts        # Express app factory
│   │   └── package.json
│   ├── web/                     # @orchestrix/web
│   │   ├── src/
│   │   │   ├── app/             # React Router routes & layouts
│   │   │   ├── components/      # UI components
│   │   │   ├── features/        # Feature modules
│   │   │   ├── hooks/           # Custom React hooks
│   │   │   ├── stores/          # Zustand stores
│   │   │   ├── lib/             # Client utilities, API client
│   │   │   └── main.tsx         # Entry point
│   │   ├── public/
│   │   └── package.json
│   └── design-system/           # @orchestrix/ui
│       ├── src/
│       │   ├── tokens/          # Design tokens (colors, spacing, typography)
│       │   ├── primitives/      # Radix UI wrappers
│       │   ├── components/      # Reusable UI components
│       │   └── animations/      # Framer Motion presets
│       └── package.json
├── docs/
│   ├── architecture/            # Ce dossier
│   └── business/
├── docker/
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   └── docker-compose.yml
└── infra/
    ├── k8s/                     # Kubernetes manifests (optionnel)
    └── monitoring/              # Prometheus + Grafana configs
```

---

## 3. Diagramme d'Architecture Haut Niveau

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENTS                                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────┐  │
│  │ Web App  │  │ PWA/Mob  │  │ API Ext  │  │ Slack/Discord  │  │
│  │ (React)  │  │          │  │          │  │   Webhooks     │  │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └───────┬────────┘  │
└───────┼──────────────┼──────────────┼───────────────┼───────────┘
        │              │              │               │
        ▼              ▼              ▼               ▼
┌─────────────────────────────────────────────────────────────────┐
│                      GATEWAY / LOAD BALANCER                     │
│                  (Nginx / Traefik / Cloudflare)                  │
└───────────────────────────┬─────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────────┐
│   API REST   │  │  WebSocket   │  │  Static Assets   │
│  (Express 5) │  │ (Socket.io)  │  │    (Vite CDN)    │
│              │  │              │  │                  │
│  /api/v1/*   │  │  /ws         │  │  /*.js, *.css    │
└──────┬───────┘  └──────┬───────┘  └──────────────────┘
       │                 │
       ▼                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      SERVICE LAYER                               │
│                                                                  │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐ │
│  │ Organisation│ │   Mission   │ │    Pulse    │ │  Agent    │ │
│  │  Service    │ │   Service   │ │   Engine    │ │  Service  │ │
│  └──────┬──────┘ └──────┬──────┘ └──────┬──────┘ └─────┬─────┘ │
│         │               │               │              │        │
│  ┌──────┴──────┐ ┌──────┴──────┐ ┌──────┴──────┐ ┌────┴──────┐ │
│  │ Notification│ │  Analytics  │ │  Capacité   │ │ Knowledge │ │
│  │  Service    │ │   Service   │ │   Service   │ │   Base    │ │
│  └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘ │
└──────────────────────────┬──────────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ PostgreSQL 17│  │    Redis 7   │  │  TimescaleDB │
│ + pgvector   │  │              │  │  (extension)  │
│              │  │ - Cache      │  │              │
│ - Données    │  │ - Sessions   │  │ - Métriques  │
│ - Full-text  │  │ - Pub/Sub    │  │ - Time-series│
│ - Vectors    │  │ - Rate limit │  │ - Agrégation │
└──────────────┘  └──────────────┘  └──────────────┘
```

---

## 4. Flux de Données Principaux

### 4.1 Création d'Organisation

```
Utilisateur → POST /api/v1/organisations
  → AuthMiddleware (JWT)
  → ValidationMiddleware (Zod)
  → OrganisationService.create(template)
    → DB: INSERT organisation
    → DB: INSERT agents (depuis template)
    → DB: INSERT rôles et hiérarchie
    → EventBus.emit('organisation.created')
      → NotificationService → WebSocket push
  → Response 201
```

### 4.2 Cycle Pulse (Exécution Agent)

```
Trigger (cron/event/mention/webhook/manual)
  → PulseEngine.schedule(agentId, missionId)
    → DB: INSERT pulse_run (status: pending)
    → Redis: publish('pulse:queue', runId)
    → PulseWorker.execute(runId)
      → AdapterFactory.get(agent.adapterType)
      → adapter.execute(context)
        → Agent exécute la mission
        → Agent appelle API Orchestrix (checkout, comment, update)
      → DB: UPDATE pulse_run (status: completed, metrics)
      → EventBus.emit('pulse.completed')
        → AnalyticsService.record(metrics)
        → WebSocket → Dashboard temps réel
```

### 4.3 Prise en Charge (Checkout Atomique)

```
Agent → POST /api/v1/missions/:id/checkout
  → DB: SELECT FOR UPDATE mission WHERE id = :id
    → Si mission.lockedBy IS NULL:
      → UPDATE mission SET lockedBy = agentId, status = 'in_progress'
      → Response 200 (success)
    → Si mission.lockedBy = agentId:
      → Response 200 (already owned)
    → Si mission.lockedBy != agentId:
      → Response 409 (conflict)
```

---

## 5. Couches d'Architecture

| Couche | Responsabilité | Technologies |
|--------|---------------|-------------|
| **Présentation** | UI, UX, interactions | React 19, Radix UI, Tailwind CSS 4, Framer Motion |
| **API Gateway** | Routing, auth, rate limiting | Express 5, JWT, Zod |
| **Services** | Logique métier, orchestration | TypeScript services, EventBus |
| **Workers** | Jobs asynchrones, Pulse engine | Bull/BullMQ sur Redis |
| **Data Access** | ORM, migrations, requêtes | Drizzle ORM |
| **Persistance** | Stockage durable | PostgreSQL 17, Redis 7, TimescaleDB |
| **Temps Réel** | Notifications live, dashboard | Socket.io, Redis Pub/Sub |
| **Infrastructure** | Conteneurs, CI/CD, monitoring | Docker, GitHub Actions, Prometheus |

---

## 6. Communication Inter-Services

### 6.1 Event Bus Interne

Orchestrix utilise un bus d'événements interne basé sur un pattern pub/sub avec Redis comme broker:

```typescript
// Événements domaine
type DomainEvent =
  | { type: 'organisation.created'; payload: { organisationId: string } }
  | { type: 'mission.created'; payload: { missionId: string; assigneeId?: string } }
  | { type: 'mission.status_changed'; payload: { missionId: string; from: Status; to: Status } }
  | { type: 'pulse.started'; payload: { runId: string; agentId: string } }
  | { type: 'pulse.completed'; payload: { runId: string; metrics: PulseMetrics } }
  | { type: 'agent.budget_warning'; payload: { agentId: string; percentUsed: number } }
  | { type: 'comment.created'; payload: { missionId: string; mentions: string[] } }
```

### 6.2 Stratégie de Communication

| Pattern | Usage | Implémentation |
|---------|-------|---------------|
| Request/Response | API REST synchrone | Express routes |
| Pub/Sub | Événements domaine | Redis Pub/Sub |
| Queue | Jobs asynchrones (Pulse, notifications) | BullMQ sur Redis |
| WebSocket | Temps réel client | Socket.io + Redis adapter |

---

## 7. Scalabilité

### 7.1 Scaling Horizontal

- **API**: Stateless, scale horizontal derrière load balancer
- **WebSocket**: Redis adapter pour Socket.io (multi-instance)
- **Workers**: BullMQ avec concurrency configurable
- **DB**: Read replicas pour les requêtes analytics

### 7.2 Stratégie de Cache

| Donnée | TTL | Invalidation |
|--------|-----|-------------|
| Sessions utilisateur | 24h | Logout / token refresh |
| Profils agents | 5min | Event-driven |
| Résultats analytics | 1min | TTL seul |
| Templates organisation | 1h | Mise à jour admin |
| Résolution permissions RBAC | 5min | Event-driven |

### 7.3 Limites et Quotas

| Ressource | Limite par défaut |
|-----------|------------------|
| Organisations par utilisateur | 10 |
| Agents par organisation | 50 (extensible) |
| Missions actives par agent | 5 |
| Pulses simultanés par agent | 1 (configurable) |
| Requêtes API | 1000/min par org |
| WebSocket connexions | 100 par org |
| Taille pièce jointe | 25 MB |

---

## 8. Packages et Dépendances

### 8.1 Dépendances Principales

| Package | Version | Usage |
|---------|---------|-------|
| react | 19.x | UI framework |
| vite | 6.x | Build tool & dev server |
| express | 5.x | HTTP server |
| drizzle-orm | latest | Type-safe ORM |
| socket.io | 4.x | WebSocket |
| zod | 3.x | Schema validation |
| @radix-ui/* | latest | Accessible UI primitives |
| tailwindcss | 4.x | Utility-first CSS |
| framer-motion | latest | Animations |
| bullmq | latest | Job queue |
| ioredis | latest | Redis client |
| jose | latest | JWT handling |
| recharts | latest | Charts & graphs |
| @tanstack/react-query | 5.x | Server state management |
| zustand | 5.x | Client state management |
| react-router | 7.x | Routing |

---

## 9. Environnements

| Env | Base de données | Redis | Usage |
|-----|----------------|-------|-------|
| **Local (dev)** | PGlite (in-process) | Redis local ou Upstash | Développement rapide, zero-config |
| **Preview** | PostgreSQL shared | Redis shared | Review par PR |
| **Staging** | PostgreSQL dédié | Redis dédié | Tests d'intégration |
| **Production** | PostgreSQL 17 cluster | Redis 7 cluster | Production |

---

## 10. Conventions

### 10.1 Nommage

- **Fichiers**: `kebab-case.ts` (ex: `organisation-service.ts`)
- **Types/Interfaces**: `PascalCase` (ex: `Organisation`, `PulseRun`)
- **Variables/Fonctions**: `camelCase` (ex: `createOrganisation`)
- **Constantes**: `UPPER_SNAKE_CASE` (ex: `MAX_AGENTS_PER_ORG`)
- **Routes API**: `kebab-case` pluriel (ex: `/api/v1/organisations`, `/api/v1/pulse-runs`)
- **Tables DB**: `snake_case` pluriel (ex: `organisations`, `pulse_runs`)
- **Colonnes DB**: `snake_case` (ex: `created_at`, `organisation_id`)

### 10.2 API Versioning

- Préfixe `/api/v1/` pour toutes les routes
- Breaking changes = nouvelle version majeure
- Dépréciation avec header `Sunset` et 6 mois de transition
