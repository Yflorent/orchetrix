# ADR-002: Drizzle ORM pour l'Accès Base de Données

**Statut:** Accepté
**Date:** 2026-04-11
**Décideurs:** Software Architect

## Contexte

Nous avons besoin d'un ORM TypeScript pour PostgreSQL qui offre type-safety, migrations et compatibilité avec PGlite pour le développement local.

## Décision

Utiliser **Drizzle ORM** avec **drizzle-kit** pour les migrations.

## Justification

- **Type-safety complète**: les requêtes sont typées de bout en bout, erreurs détectées à la compilation
- **Proche du SQL**: API relationnelle qui ne masque pas le SQL, permettant des requêtes complexes optimisées
- **PGlite compatible**: fonctionne avec PGlite pour le mode développement local zero-config
- **Performances**: pas de couche d'abstraction lourde, requêtes générées proches du SQL natif
- **Migrations**: `drizzle-kit` génère les migrations SQL depuis le schéma TypeScript
- **Léger**: ~30KB bundle, pas de dépendances lourdes

## Alternatives Considérées

- **Prisma**: plus populaire mais client généré lourd, moins de contrôle SQL, pas de support PGlite natif
- **TypeORM**: API DataMapper/ActiveRecord classique mais type-safety inférieure
- **Kysely**: excellent query builder mais pas d'ORM complet (pas de relations, pas de migrations intégrées)
- **SQL brut + types manuels**: maximum de contrôle mais maintenance des types trop coûteuse

## Conséquences

- Les schémas DB sont définis en TypeScript (source of truth)
- Les migrations SQL sont générées automatiquement
- Les jointures complexes restent lisibles (API relationnelle)
- Compatibilité PGlite pour le dev local sans Docker PostgreSQL
