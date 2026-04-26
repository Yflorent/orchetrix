# ADR-005: TimescaleDB pour les Métriques et Analytics

**Statut:** Partiellement implémenté
**Date:** 2026-04-11
**Mise à jour:** 2026-04-19
**Décideurs:** Software Architect

## Contexte

Orchestrix collecte des métriques time-series (durée pulses, coûts, activité agents) qui doivent être agrégées efficacement pour les dashboards KPI et l'export de rapports.

## Décision

Utiliser **TimescaleDB** (extension PostgreSQL) pour le stockage et l'agrégation des métriques time-series.

## Justification

- **Extension PG native**: pas de service supplémentaire à opérer, même instance PostgreSQL
- **Hypertables**: partitionnement automatique par temps, performances de lecture/écriture optimisées
- **Agrégations continues**: vues matérialisées rafraîchies automatiquement (hourly, daily)
- **Compression**: compression native des données anciennes (90%+ de réduction)
- **SQL standard**: requêtes avec les fonctions SQL standards + fonctions time-series (`time_bucket`, etc.)
- **Politique de rétention**: suppression automatique des données anciennes par hypertable

## Alternatives Considérées

- **InfluxDB**: dédié time-series mais nécessite un service séparé et un langage de requête différent (Flux)
- **ClickHouse**: excellent pour l'analytics mais trop lourd pour notre volume initial
- **PostgreSQL nu**: fonctionne mais sans les optimisations de partitionnement et d'agrégation continue
- **Prometheus long-term**: conçu pour les métriques infra, pas les métriques métier custom

## État d'implémentation (avril 2026)

- **Docker-compose utilise `postgres:17-alpine`**, pas encore `timescale/timescaledb`. La migration vers l'image TimescaleDB reste à faire.
- Les métriques sont stockées dans des tables Drizzle classiques (`metrics_raw`, `metrics_hourly`, `metrics_daily`) avec agrégation applicative, pas via hypertables ni vues matérialisées continues.
- Les fonctions TimescaleDB (`time_bucket`, compression, rétention automatique) ne sont pas encore utilisées.
- En mode PGlite (dev local), les métriques utilisent les mêmes tables simples.

## Conséquences (cible)

- L'image Docker utilisera `timescale/timescaledb` au lieu de `postgres`
- Les métriques brutes auront une rétention courte (30 jours), les agrégats plus longue (2 ans)
- Les requêtes analytics utiliseront les vues matérialisées pour les performances
- En mode dev local (PGlite), TimescaleDB n'est pas disponible — les métriques sont stockées dans une table simple avec agrégation manuelle
