# ADR-001: Monorepo avec pnpm Workspaces

**Statut:** Accepté
**Date:** 2026-04-11
**Décideurs:** Software Architect

## Contexte

Orchestrix est composé de plusieurs packages (API, frontend, design system, shared types, DB). Nous devons choisir entre un monorepo et des repos séparés.

## Décision

Utiliser un monorepo avec **pnpm workspaces** et **Turborepo** pour le pipeline de build.

## Justification

- **Partage de code**: types TypeScript, schémas Zod et constantes partagés entre frontend et backend sans publier de packages npm
- **Refactoring atomique**: un changement de type partagé se propage immédiatement à tous les consommateurs
- **CI simplifiée**: un seul pipeline, Turborepo gère le cache et l'ordre de build
- **DX**: `pnpm dev` lance tout l'environnement, pas besoin de coordonner plusieurs repos
- **pnpm** choisi pour sa gestion stricte des dépendances (pas de hoisting implicite) et ses performances

## Alternatives Considérées

- **Multi-repo** avec packages npm privés: trop de friction pour les changements cross-package
- **Nx**: plus lourd que Turborepo pour notre taille de projet
- **npm/yarn workspaces**: pnpm est plus strict et performant

## Conséquences

- Tous les développeurs travaillent dans le même dépôt
- Le CI doit supporter les builds partiels (Turborepo cache)
- Les packages doivent déclarer explicitement leurs dépendances internes
