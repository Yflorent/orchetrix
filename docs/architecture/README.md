# Orchestrix - Documentation Architecture

Ce dossier contient la documentation d'architecture technique complète d'Orchestrix.

## Documents

| Document | Description |
|----------|-------------|
| [system.md](./system.md) | Architecture globale, monorepo, flux de données, couches |
| [backend.md](./backend.md) | API REST, middleware, services, Pulse Engine, adaptateurs agents |
| [frontend.md](./frontend.md) | React 19, routing, state management, design system, composants visuels |
| [database.md](./database.md) | Schéma PostgreSQL complet, TimescaleDB, pgvector, Drizzle ORM |
| [realtime.md](./realtime.md) | WebSocket/Socket.io, namespaces, rooms, event pipeline |
| [analytics.md](./analytics.md) | Métriques, KPIs, agrégations, alertes, export |
| [security.md](./security.md) | Auth JWT/SSO, RBAC, chiffrement, multi-tenant, audit, conformité |
| [infrastructure.md](./infrastructure.md) | Docker, CI/CD GitHub Actions, Kubernetes, monitoring, backup |
| [adrs/](./adrs/) | Architecture Decision Records (7 ADRs) |

## Stack Technique

| Couche | Technologies |
|--------|-------------|
| Frontend | React 19, Vite 6, Tailwind CSS 4, Radix UI, Framer Motion |
| Backend | Node.js 22, Express 5, TypeScript 5.5 strict |
| Base de données | PostgreSQL 17, Drizzle ORM, PGlite (dev local) |
| Time-series | TimescaleDB (extension PG) |
| Cache | Redis 7 |
| Recherche | pgvector + full-text PG |
| Temps réel | WebSocket (Socket.io) |
| CI/CD | GitHub Actions |
| Conteneurs | Docker, Docker Compose, Kubernetes (optionnel) |
| Monitoring | Prometheus + Grafana |
| Tests | Vitest, Playwright, Testing Library |
