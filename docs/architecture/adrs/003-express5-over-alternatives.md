# ADR-003: Express 5 pour le Backend HTTP

**Statut:** Accepté
**Date:** 2026-04-11
**Décideurs:** Software Architect

## Contexte

Nous devons choisir un framework HTTP pour le backend API. Express 5 vient de sortir en version stable avec le support natif des async handlers.

## Décision

Utiliser **Express 5** comme framework HTTP backend.

## Justification

- **Maturité**: écosystème le plus riche de Node.js, documentation abondante
- **Express 5**: support natif des async/await (plus de `next(err)` pour les erreurs async)
- **Middleware ecosystem**: helmet, cors, compression, rate-limit tous compatibles
- **Socket.io**: intégration native avec le serveur HTTP Express
- **Flexibilité**: pas d'opinions sur la structure, adapté à notre architecture en couches
- **Familiarité**: la plupart des développeurs Node.js connaissent Express

## Alternatives Considérées

- **Fastify**: plus performant en benchmarks bruts, mais l'écart est négligeable pour notre charge, et l'écosystème middleware est plus petit
- **Hono**: excellent pour les edge functions mais trop minimal pour notre cas (workers, WebSocket, etc.)
- **NestJS**: framework complet avec DI mais trop opinionné pour notre architecture, overhead d'apprentissage
- **Koa**: similaire à Express mais écosystème plus petit, pas de gain significatif

## Conséquences

- Structure du projet libre (nous suivons le pattern routes → middleware → services)
- Middleware pipeline explicite et composable
- Socket.io s'intègre directement sur le serveur HTTP
