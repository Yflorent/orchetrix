# Orchestrix - Architecture Backend

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

Le backend Orchestrix est un serveur Express 5 TypeScript structuré en couches: routes → middleware → services → data access. Il expose une API REST versionnée et un serveur WebSocket pour le temps réel.

---

## 2. Structure du Package API

```
packages/api/src/
├── server.ts                    # Express app factory
├── config.ts                    # Environment config (Zod-validated)
├── routes/
│   ├── index.ts                 # Route aggregator
│   ├── v1/
│   │   ├── organisations.ts     # CRUD organisations
│   │   ├── agents.ts            # CRUD agents, hiérarchie
│   │   ├── missions.ts          # CRUD missions, checkout, comments
│   │   ├── pulses.ts            # Pulse runs, logs
│   │   ├── capacites.ts         # Gestion capacités
│   │   ├── analytics.ts         # Métriques, KPIs
│   │   ├── notifications.ts     # Préférences notifications
│   │   ├── knowledge.ts         # Knowledge base CRUD
│   │   ├── marketplace.ts       # Catalogue, installation
│   │   └── auth.ts              # Login, register, refresh, SSO
│   └── health.ts                # Health check
├── middleware/
│   ├── auth.ts                  # JWT verification + session
│   ├── rbac.ts                  # Permission checking
│   ├── validation.ts            # Zod schema validation
│   ├── rate-limit.ts            # Rate limiting (Redis-backed)
│   ├── tenant.ts                # Organisation context injection
│   ├── error-handler.ts         # Global error handler
│   └── audit.ts                 # Audit trail logging
├── services/
│   ├── organisation.service.ts
│   ├── agent.service.ts
│   ├── mission.service.ts
│   ├── pulse.service.ts
│   ├── notification.service.ts
│   ├── analytics.service.ts
│   ├── capacite.service.ts
│   ├── knowledge.service.ts
│   ├── auth.service.ts
│   └── marketplace.service.ts
├── adapters/
│   ├── adapter.interface.ts     # Interface commune
│   ├── claude.adapter.ts        # Anthropic Claude
│   ├── codex.adapter.ts         # OpenAI Codex
│   ├── gemini.adapter.ts        # Google Gemini
│   └── http.adapter.ts          # HTTP générique
├── events/
│   ├── event-bus.ts             # Redis-backed event bus
│   ├── handlers/
│   │   ├── mission-events.ts
│   │   ├── pulse-events.ts
│   │   ├── notification-events.ts
│   │   └── analytics-events.ts
│   └── types.ts                 # Event type definitions
├── workers/
│   ├── pulse-worker.ts          # Pulse execution queue
│   ├── notification-worker.ts   # Notification delivery queue
│   └── analytics-worker.ts      # Metrics aggregation queue
├── websocket/
│   ├── server.ts                # Socket.io setup
│   ├── namespaces/
│   │   ├── dashboard.ts         # Dashboard temps réel
│   │   ├── missions.ts          # Mission updates
│   │   └── notifications.ts     # User notifications
│   └── auth.ts                  # WebSocket auth middleware
└── utils/
    ├── logger.ts                # Structured logging (pino)
    ├── crypto.ts                # Encryption utilities
    └── pagination.ts            # Cursor-based pagination
```

---

## 3. Middleware Pipeline

Chaque requête traverse les middleware dans cet ordre:

```
Request
  │
  ▼
┌──────────────────┐
│  Rate Limiter    │  → 429 si quota dépassé
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Auth (JWT)      │  → 401 si token invalide/expiré
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Tenant Context  │  → Injecte req.organisationId depuis le token
└────────┬─────────┘
         ▼
┌──────────────────┐
│  RBAC Check      │  → 403 si permissions insuffisantes
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Validation Zod  │  → 400 si body/params invalides
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Audit Logger    │  → Enregistre l'action
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Route Handler   │  → Logique métier
└────────┬─────────┘
         ▼
┌──────────────────┐
│  Error Handler   │  → Catch-all, format erreur uniforme
└──────────────────┘
```

---

## 4. API REST - Endpoints Principaux

### 4.1 Authentification

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/v1/auth/register` | Inscription utilisateur |
| POST | `/api/v1/auth/login` | Connexion (retourne JWT) |
| POST | `/api/v1/auth/refresh` | Renouvellement token |
| POST | `/api/v1/auth/logout` | Invalidation session |
| POST | `/api/v1/auth/sso/:provider` | Initiation SSO (Google, Microsoft, Okta) |
| GET | `/api/v1/auth/sso/:provider/callback` | Callback SSO |

### 4.2 Organisations

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/v1/organisations` | Créer (avec template) |
| GET | `/api/v1/organisations` | Lister mes organisations |
| GET | `/api/v1/organisations/:id` | Détail |
| PATCH | `/api/v1/organisations/:id` | Modifier |
| DELETE | `/api/v1/organisations/:id` | Archiver |
| GET | `/api/v1/organisations/:id/dashboard` | Dashboard org |

### 4.3 Agents

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/v1/organisations/:orgId/agents` | Créer agent |
| GET | `/api/v1/organisations/:orgId/agents` | Lister agents |
| GET | `/api/v1/agents/:id` | Détail agent |
| PATCH | `/api/v1/agents/:id` | Modifier agent |
| DELETE | `/api/v1/agents/:id` | Désactiver agent |
| GET | `/api/v1/agents/:id/hierarchy` | Chaîne de commandement |
| POST | `/api/v1/agents/:id/capacites/sync` | Sync capacités |
| GET | `/api/v1/agents/:id/metrics` | Métriques agent |

### 4.4 Missions

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/v1/organisations/:orgId/missions` | Créer mission |
| GET | `/api/v1/organisations/:orgId/missions` | Lister (filtres: status, assignee, priority, label, q) |
| GET | `/api/v1/missions/:id` | Détail mission |
| PATCH | `/api/v1/missions/:id` | Modifier mission |
| POST | `/api/v1/missions/:id/checkout` | Prise en charge atomique |
| POST | `/api/v1/missions/:id/release` | Libérer mission |
| GET | `/api/v1/missions/:id/comments` | Commentaires |
| POST | `/api/v1/missions/:id/comments` | Ajouter commentaire |
| GET | `/api/v1/missions/:id/documents/:key` | Document mission |
| PUT | `/api/v1/missions/:id/documents/:key` | Créer/MAJ document |
| GET | `/api/v1/missions/:id/attachments` | Pièces jointes |
| POST | `/api/v1/missions/:id/attachments` | Upload pièce jointe |

### 4.5 Pulses

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/v1/agents/:id/pulse` | Déclencher Pulse manuel |
| GET | `/api/v1/agents/:id/pulse-runs` | Historique runs |
| GET | `/api/v1/pulse-runs/:runId` | Détail run |
| GET | `/api/v1/pulse-runs/:runId/logs` | Logs du run |
| POST | `/api/v1/pulse-runs/:runId/cancel` | Annuler run |

### 4.6 Analytics

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/v1/organisations/:orgId/analytics/velocity` | Vélocité |
| GET | `/api/v1/organisations/:orgId/analytics/throughput` | Throughput |
| GET | `/api/v1/organisations/:orgId/analytics/costs` | Coûts par agent/objectif |
| GET | `/api/v1/organisations/:orgId/analytics/agent-activity` | Heatmap données |
| GET | `/api/v1/organisations/:orgId/analytics/mission-flow` | Flow de travail |

---

## 5. Services - Logique Métier

### 5.1 Pattern Service

Chaque service suit ce pattern:

```typescript
// organisation.service.ts
export class OrganisationService {
  constructor(
    private db: DrizzleClient,
    private eventBus: EventBus,
    private cache: RedisClient,
  ) {}

  async create(userId: string, input: CreateOrganisationInput): Promise<Organisation> {
    // 1. Validation métier
    await this.validateUserOrgLimit(userId);

    // 2. Transaction DB
    const org = await this.db.transaction(async (tx) => {
      const org = await tx.insert(organisations).values({...}).returning();

      // Appliquer template si fourni
      if (input.template) {
        await this.applyTemplate(tx, org.id, input.template);
      }
      return org;
    });

    // 3. Événement domaine
    await this.eventBus.emit({ type: 'organisation.created', payload: { organisationId: org.id } });

    // 4. Invalidation cache
    await this.cache.del(`user:${userId}:organisations`);

    return org;
  }
}
```

### 5.2 Pulse Engine (Service Principal)

Le Pulse Engine est le coeur d'Orchestrix - il orchestre l'exécution des agents:

```typescript
export class PulseEngine {
  // Triggers supportés
  private triggers: PulseTrigger[] = ['schedule', 'event', 'mention', 'webhook', 'manual'];

  async schedule(trigger: PulseTrigger, agentId: string, missionId?: string): Promise<PulseRun> {
    // 1. Vérifier budget agent
    const agent = await this.agentService.get(agentId);
    if (agent.budgetPercentUsed >= 100) {
      throw new BudgetExceededError(agentId);
    }

    // 2. Vérifier concurrence
    const activeRuns = await this.getActiveRuns(agentId);
    if (activeRuns.length >= agent.maxConcurrentRuns) {
      return this.enqueue(agentId, missionId); // File d'attente
    }

    // 3. Créer le run
    const run = await this.createRun({ agentId, missionId, trigger });

    // 4. Publier dans la queue
    await this.queue.add('pulse:execute', { runId: run.id }, {
      attempts: 1, // Pas de retry auto - l'agent doit gérer
      timeout: agent.timeoutSec * 1000,
    });

    return run;
  }

  async execute(runId: string): Promise<void> {
    const run = await this.getRun(runId);
    const agent = await this.agentService.get(run.agentId);

    // Sélectionner l'adaptateur
    const adapter = AdapterFactory.create(agent.adapterType, agent.adapterConfig);

    // Construire le contexte d'exécution
    const context = await this.buildContext(run, agent);

    try {
      await adapter.execute(context);
      await this.completeRun(runId, 'completed');
    } catch (error) {
      await this.completeRun(runId, 'failed', error);
    }
  }
}
```

---

## 6. Adaptateurs Agent

### 6.1 Interface Commune

```typescript
export interface AgentAdapter {
  readonly type: string;

  execute(context: PulseContext): Promise<PulseResult>;
  cancel(runId: string): Promise<void>;
  healthCheck(): Promise<boolean>;
}

export interface PulseContext {
  runId: string;
  agentId: string;
  organisationId: string;
  mission?: MissionContext;
  trigger: PulseTrigger;
  apiEndpoint: string;     // URL callback pour l'agent
  apiToken: string;        // JWT éphémère pour ce run
  environment: Record<string, string>;
}
```

### 6.2 Adaptateurs Implémentés

| Adaptateur | Provider | Communication |
|-----------|----------|---------------|
| `claude` | Anthropic Claude | Claude Code CLI / API |
| `codex` | OpenAI Codex | Codex CLI / API |
| `gemini` | Google Gemini | Gemini API |
| `http` | Générique | HTTP POST webhook |

Chaque adaptateur traduit le `PulseContext` en format natif du provider et injecte les variables d'environnement nécessaires.

---

## 7. Gestion d'Erreurs

### 7.1 Format Erreur Uniforme

```typescript
interface ApiError {
  status: number;
  code: string;           // ex: 'MISSION_LOCKED', 'BUDGET_EXCEEDED'
  message: string;        // Message lisible
  details?: unknown;      // Détails additionnels (validation errors, etc.)
  requestId: string;      // Pour traçabilité
}
```

### 7.2 Codes d'Erreur Domaine

| Code | HTTP | Description |
|------|------|-------------|
| `AUTH_INVALID_TOKEN` | 401 | Token JWT invalide ou expiré |
| `AUTH_INSUFFICIENT_PERMISSIONS` | 403 | Permissions RBAC insuffisantes |
| `ORGANISATION_NOT_FOUND` | 404 | Organisation inexistante |
| `MISSION_LOCKED` | 409 | Mission déjà prise en charge par un autre agent |
| `AGENT_BUDGET_EXCEEDED` | 402 | Budget agent épuisé |
| `PULSE_CONCURRENT_LIMIT` | 429 | Limite de runs simultanés atteinte |
| `VALIDATION_ERROR` | 400 | Erreur de validation Zod |
| `RATE_LIMIT_EXCEEDED` | 429 | Quota API dépassé |

---

## 8. Background Workers

### 8.1 Architecture Queue

```
┌─────────────────┐     ┌─────────────────┐
│  BullMQ Queue   │────▶│  Worker Process  │
│                 │     │                  │
│ pulse:execute   │     │ PulseWorker      │
│ notify:send     │     │ NotificationWkr  │
│ analytics:agg   │     │ AnalyticsWorker  │
│ cleanup:expire  │     │ CleanupWorker    │
└─────────────────┘     └─────────────────┘
        │                        │
        ▼                        ▼
   Redis 7 (broker)        PostgreSQL (results)
```

### 8.2 Workers

| Worker | Queue | Concurrence | Description |
|--------|-------|-------------|-------------|
| `PulseWorker` | `pulse:execute` | 10 | Exécution des Pulses via adaptateurs |
| `NotificationWorker` | `notify:send` | 20 | Envoi notifications (email, Slack, push) |
| `AnalyticsWorker` | `analytics:agg` | 5 | Agrégation métriques vers TimescaleDB |
| `CleanupWorker` | `cleanup:expire` | 1 | Nettoyage sessions, logs expirés |

---

## 9. Logging et Observabilité

### 9.1 Logging Structuré (Pino)

```typescript
// Chaque requête enrichie avec:
{
  level: 'info',
  requestId: 'uuid',
  organisationId: 'uuid',
  agentId: 'uuid',        // si applicable
  userId: 'uuid',         // si applicable
  method: 'POST',
  path: '/api/v1/missions/abc/checkout',
  statusCode: 200,
  durationMs: 45,
  timestamp: '2026-04-11T10:00:00.000Z'
}
```

### 9.2 Métriques Prometheus

| Métrique | Type | Description |
|----------|------|-------------|
| `http_requests_total` | Counter | Total requêtes par route/status |
| `http_request_duration_ms` | Histogram | Latence par route |
| `pulse_runs_total` | Counter | Total runs par adapter/status |
| `pulse_run_duration_ms` | Histogram | Durée des Pulses |
| `active_websocket_connections` | Gauge | Connexions WS actives |
| `queue_depth` | Gauge | Profondeur des queues BullMQ |
| `agent_budget_percent` | Gauge | Budget consommé par agent |
