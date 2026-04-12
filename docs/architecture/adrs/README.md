# Architecture Decision Records (ADR)

Ce dossier contient les décisions architecturales clés du projet Orchestrix.

## Index

| # | Titre | Statut |
|---|-------|--------|
| [001](./001-monorepo-pnpm.md) | Monorepo avec pnpm Workspaces | Accepté |
| [002](./002-drizzle-orm.md) | Drizzle ORM pour l'Accès Base de Données | Accepté |
| [003](./003-express5-over-alternatives.md) | Express 5 pour le Backend HTTP | Accepté |
| [004](./004-radix-ui-tailwind-framer.md) | Radix UI + Tailwind CSS 4 + Framer Motion | Accepté |
| [005](./005-timescaledb-analytics.md) | TimescaleDB pour les Métriques et Analytics | Accepté |
| [006](./006-pgvector-knowledge-base.md) | pgvector pour la Knowledge Base | Accepté |
| [007](./007-zustand-tanstack-query.md) | Zustand + TanStack React Query | Accepté |
| [008](./008-terminologie-orchestrix.md) | Terminologie Métier Orchestrix | Accepté |

## Template

Pour ajouter un nouvel ADR, copier le template suivant:

```markdown
# ADR-NNN: Titre

**Statut:** Proposé / Accepté / Déprécié / Remplacé par ADR-XXX
**Date:** YYYY-MM-DD
**Décideurs:** ...

## Contexte
## Décision
## Justification
## Alternatives Considérées
## Conséquences
```
