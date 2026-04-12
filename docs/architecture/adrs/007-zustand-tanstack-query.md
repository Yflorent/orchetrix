# ADR-007: Zustand + TanStack React Query pour le State Management

**Statut:** Accepté
**Date:** 2026-04-11
**Décideurs:** Software Architect

## Contexte

Le frontend nécessite une gestion d'état pour les données serveur (missions, agents, analytics) et l'état UI client (sidebar, thème, modals).

## Décision

Utiliser **TanStack React Query v5** pour le server state et **Zustand v5** pour le client state.

## Justification

### TanStack React Query
- Gestion complète du cache serveur (stale-while-revalidate, background refetch)
- Optimistic updates natifs (checkout mission, changement statut)
- Invalidation de cache fine (par query key)
- Devtools pour debug
- Mutations avec rollback en cas d'erreur
- Prefetching pour navigation instantanée

### Zustand
- API minimale (~1KB), pas de boilerplate
- Pas de Provider/Context nécessaire
- Performances: subscribe sélectif, pas de re-render inutile
- Middleware intégrés (persist, devtools, immer)
- Simple à tester

### Séparation des Responsabilités
- Server state (React Query): missions, agents, analytics, commentaires
- Client state (Zustand): sidebar ouvert/fermé, thème, modale active, WebSocket connexion
- URL state (React Router): filtres, pagination, onglet actif
- Form state (React Hook Form): formulaires

## Alternatives Considérées

- **Redux Toolkit + RTK Query**: plus lourd, plus de boilerplate, RTK Query moins mature que React Query
- **Jotai / Recoil**: bon pour l'état atomique mais n'inclut pas la gestion du cache serveur
- **SWR**: similaire à React Query mais moins de fonctionnalités (pas de mutations structurées)
- **Context seul**: suffisant pour le thème mais pas pour le cache serveur (performance)

## Conséquences

- Les données serveur ne sont jamais stockées dans Zustand
- Les composants utilisent des hooks React Query (`useQuery`, `useMutation`) pour les données serveur
- Zustand est réservé à l'état purement client-side
- Les query keys sont structurées et centralisées dans un fichier dédié
