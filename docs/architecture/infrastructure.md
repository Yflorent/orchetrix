# Orchestrix - Architecture Infrastructure

**Version:** 1.0
**Date:** 2026-04-11
**Auteur:** Software Architect

---

## 1. Vue d'Ensemble

L'infrastructure Orchestrix est conteneurisée avec Docker, orchestrée optionnellement via Kubernetes, avec CI/CD GitHub Actions et monitoring Prometheus + Grafana.

---

## 2. Docker

### 2.1 Docker Compose (Développement & Production Simple)

```yaml
# docker/docker-compose.yml
version: '3.9'

services:
  # --- Application ---
  api:
    build:
      context: ..
      dockerfile: docker/Dockerfile.api
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: production
      DATABASE_URL: postgresql://orchestrix:${DB_PASSWORD}@postgres:5432/orchestrix
      REDIS_URL: redis://redis:6379
      JWT_SECRET: ${JWT_SECRET}
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  web:
    build:
      context: ..
      dockerfile: docker/Dockerfile.web
    ports:
      - "8080:80"
    depends_on:
      - api
    restart: unless-stopped

  # --- Workers ---
  worker-pulse:
    build:
      context: ..
      dockerfile: docker/Dockerfile.api
    command: ["node", "dist/workers/pulse-worker.js"]
    environment:
      DATABASE_URL: postgresql://orchestrix:${DB_PASSWORD}@postgres:5432/orchestrix
      REDIS_URL: redis://redis:6379
    depends_on:
      - postgres
      - redis
    restart: unless-stopped

  worker-notification:
    build:
      context: ..
      dockerfile: docker/Dockerfile.api
    command: ["node", "dist/workers/notification-worker.js"]
    environment:
      DATABASE_URL: postgresql://orchestrix:${DB_PASSWORD}@postgres:5432/orchestrix
      REDIS_URL: redis://redis:6379
      SMTP_HOST: ${SMTP_HOST}
      SMTP_PORT: ${SMTP_PORT}
      SMTP_USER: ${SMTP_USER}
      SMTP_PASSWORD: ${SMTP_PASSWORD}
    depends_on:
      - postgres
      - redis
    restart: unless-stopped

  worker-analytics:
    build:
      context: ..
      dockerfile: docker/Dockerfile.api
    command: ["node", "dist/workers/analytics-worker.js"]
    environment:
      DATABASE_URL: postgresql://orchestrix:${DB_PASSWORD}@postgres:5432/orchestrix
      REDIS_URL: redis://redis:6379
    depends_on:
      - postgres
      - redis
    restart: unless-stopped

  # --- Data ---
  postgres:
    image: timescale/timescaledb:latest-pg17
    ports:
      - "5432:5432"
    environment:
      POSTGRES_DB: orchestrix
      POSTGRES_USER: orchestrix
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./init-extensions.sql:/docker-entrypoint-initdb.d/01-extensions.sql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U orchestrix"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  # --- Monitoring ---
  prometheus:
    image: prom/prometheus:latest
    ports:
      - "9090:9090"
    volumes:
      - ../infra/monitoring/prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus_data:/prometheus
    restart: unless-stopped

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3001:3000"
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD}
    volumes:
      - ../infra/monitoring/grafana/dashboards:/etc/grafana/provisioning/dashboards
      - ../infra/monitoring/grafana/datasources:/etc/grafana/provisioning/datasources
      - grafana_data:/var/lib/grafana
    depends_on:
      - prometheus
    restart: unless-stopped

volumes:
  postgres_data:
  redis_data:
  prometheus_data:
  grafana_data:
```

### 2.2 Dockerfile API (Multi-stage)

```dockerfile
# docker/Dockerfile.api
FROM node:22-alpine AS base
RUN corepack enable pnpm

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/api/package.json packages/api/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
RUN pnpm install --frozen-lockfile --prod=false

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages/api/node_modules ./packages/api/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=deps /app/packages/db/node_modules ./packages/db/node_modules
COPY . .
RUN pnpm run build --filter=@orchestrix/api

FROM base AS production
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/packages/api/dist ./dist
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/packages/db/dist ./packages/db/dist
EXPOSE 3000
USER node
CMD ["node", "dist/server.js"]
```

### 2.3 Dockerfile Web (Nginx)

```dockerfile
# docker/Dockerfile.web
FROM node:22-alpine AS base
RUN corepack enable pnpm

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/web/package.json packages/web/
COPY packages/shared/package.json packages/shared/
COPY packages/design-system/package.json packages/design-system/
RUN pnpm install --frozen-lockfile --prod=false

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm run build --filter=@orchestrix/web
  
FROM nginx:alpine AS production
COPY --from=build /app/packages/web/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

---

## 3. CI/CD (GitHub Actions)

### 3.1 Pipeline CI

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm run lint
      - run: pnpm run typecheck

  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: timescale/timescaledb:latest-pg17
        env:
          POSTGRES_DB: orchestrix_test
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
        ports: ['5432:5432']
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      redis:
        image: redis:7-alpine
        ports: ['6379:6379']
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm run test
        env:
          DATABASE_URL: postgresql://test:test@localhost:5432/orchestrix_test
          REDIS_URL: redis://localhost:6379

  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm run build

  e2e:
    runs-on: ubuntu-latest
    needs: [build]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: npx playwright install --with-deps
      - run: pnpm run test:e2e
```

### 3.2 Deploy Preview (PR)

```yaml
# .github/workflows/deploy-preview.yml
name: Deploy Preview
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  deploy-preview:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm run build --filter=@orchestrix/web
      # Deploy to preview URL (Vercel, Netlify, or similar)
      - name: Deploy to preview
        run: echo "Deploy to preview environment"
      - name: Comment PR with preview URL
        uses: actions/github-script@v7
        with:
          script: |
            github.rest.issues.createComment({
              issue_number: context.issue.number,
              owner: context.repo.owner,
              repo: context.repo.repo,
              body: '🚀 Preview deployed: https://preview-${{ github.event.number }}.orchestrix.dev'
            })
```

---

## 4. Monitoring

### 4.1 Prometheus Config

```yaml
# infra/monitoring/prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'orchestrix-api'
    static_configs:
      - targets: ['api:3000']
    metrics_path: '/metrics'

  - job_name: 'orchestrix-workers'
    static_configs:
      - targets:
          - 'worker-pulse:3000'
          - 'worker-notification:3000'
          - 'worker-analytics:3000'

  - job_name: 'redis'
    static_configs:
      - targets: ['redis-exporter:9121']

  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres-exporter:9187']
```

### 4.2 Grafana Dashboards Pré-configurés

| Dashboard | Métriques | Usage |
|-----------|-----------|-------|
| **API Overview** | Requêtes/sec, latence p50/p95/p99, erreurs | Santé API |
| **Pulse Engine** | Runs actifs, durée, succès/échec, queue depth | Santé exécution agents |
| **Database** | Connexions, query time, cache hit ratio, disk usage | Santé DB |
| **Redis** | Mémoire, hit rate, connexions, pub/sub channels | Santé cache |
| **WebSocket** | Connexions actives, messages/sec, reconnections | Santé temps réel |
| **Business KPIs** | Missions complétées, coûts, agents actifs | Vue métier |

### 4.3 Alerting Rules

```yaml
# infra/monitoring/alerts.yml
groups:
  - name: orchestrix
    rules:
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) > 0.05
        for: 5m
        labels: { severity: critical }
        annotations:
          summary: "Error rate > 5% for 5 minutes"

      - alert: HighLatency
        expr: histogram_quantile(0.95, rate(http_request_duration_ms_bucket[5m])) > 2000
        for: 5m
        labels: { severity: warning }
        annotations:
          summary: "P95 latency > 2s for 5 minutes"

      - alert: QueueBacklog
        expr: queue_depth{queue="pulse:execute"} > 50
        for: 10m
        labels: { severity: warning }
        annotations:
          summary: "Pulse queue depth > 50 for 10 minutes"

      - alert: DatabaseConnectionsHigh
        expr: pg_stat_activity_count > 80
        for: 5m
        labels: { severity: warning }

      - alert: RedisMemoryHigh
        expr: redis_memory_used_bytes / redis_memory_max_bytes > 0.85
        for: 5m
        labels: { severity: warning }
```

---

## 5. Kubernetes (Optionnel - Production Scale)

### 5.1 Architecture K8s

```
┌─────────────────────────────────────────────────────┐
│                  Kubernetes Cluster                   │
│                                                      │
│  ┌─────────────────┐  ┌──────────────────────────┐  │
│  │    Ingress       │  │    Namespace: orchestrix  │  │
│  │  (Traefik/Nginx) │  │                          │  │
│  └────────┬────────┘  │  ┌──────┐  ┌──────────┐  │  │
│           │           │  │ API  │  │ Workers   │  │  │
│           ├──────────▶│  │ x3   │  │ pulse x5  │  │  │
│           │           │  │      │  │ notif x3  │  │  │
│           │           │  │      │  │ analyt x2 │  │  │
│           │           │  └──────┘  └──────────┘  │  │
│           │           │                          │  │
│           │           │  ┌──────┐  ┌──────────┐  │  │
│           └──────────▶│  │ Web  │  │ Redis    │  │  │
│                       │  │ x2   │  │ (cluster) │  │  │
│                       │  └──────┘  └──────────┘  │  │
│                       │                          │  │
│                       │  ┌─────────────────────┐ │  │
│                       │  │ PostgreSQL (managed) │ │  │
│                       │  │ or StatefulSet       │ │  │
│                       │  └─────────────────────┘ │  │
│                       └──────────────────────────┘  │
└─────────────────────────────────────────────────────┘
```

### 5.2 Scaling Policy

| Service | Min | Max | Metric | Target |
|---------|-----|-----|--------|--------|
| API | 2 | 10 | CPU | 70% |
| Web | 2 | 5 | CPU | 80% |
| Worker Pulse | 2 | 20 | Queue depth | < 10 |
| Worker Notification | 1 | 10 | Queue depth | < 20 |
| Worker Analytics | 1 | 5 | CPU | 70% |

---

## 6. Environnements

| Env | Infra | DB | Redis | Déploiement |
|-----|-------|-----|-------|-------------|
| **Local** | Docker Compose | PGlite ou PG container | Redis container | `pnpm dev` |
| **CI** | GitHub Actions | PG service container | Redis service | Automatique sur PR |
| **Preview** | Docker Compose (cloud) | PG shared instance | Redis shared | Automatique sur PR |
| **Staging** | K8s ou Docker Compose | PG dédié | Redis dédié | Merge sur `develop` |
| **Production** | K8s ou Docker Compose | PG 17 cluster (managed) | Redis 7 cluster | Merge sur `main` + tag |

---

## 7. Backup & Recovery

### 7.1 PostgreSQL

| Type | Fréquence | Rétention | Méthode |
|------|-----------|-----------|---------|
| Full backup | Quotidien 3h AM | 30 jours | `pg_dump` compressé |
| WAL archiving | Continu | 7 jours | `pg_basebackup` + WAL |
| Point-in-time recovery | N/A | 7 jours | WAL replay |

### 7.2 Redis

- AOF (Append Only File) persisté toutes les secondes
- Snapshot RDB toutes les heures
- Rétention: 7 jours

### 7.3 Procédure de Recovery

1. Identifier le point de restauration (timestamp)
2. Restaurer le backup PG le plus proche avant le timestamp
3. Rejouer les WAL jusqu'au timestamp exact
4. Vérifier l'intégrité des données
5. Redémarrer les services

RPO (Recovery Point Objective): < 1 minute
RTO (Recovery Time Objective): < 30 minutes
