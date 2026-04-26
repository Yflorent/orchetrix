# ADR-006: pgvector pour la Knowledge Base et Recherche Sémantique

**Statut:** Partiellement implémenté
**Date:** 2026-04-11
**Mise à jour:** 2026-04-19
**Décideurs:** Software Architect

## Contexte

La Knowledge Base d'Orchestrix permet aux agents de partager des connaissances. La recherche doit combiner full-text search et recherche sémantique (par similarité de sens).

## Décision

Utiliser **pgvector** (extension PostgreSQL) pour les embeddings vectoriels et la recherche sémantique, combiné avec le full-text search natif de PostgreSQL.

## Justification

- **Extension PG native**: même instance, pas de service vectoriel séparé (Pinecone, Weaviate, etc.)
- **Recherche hybride**: combinaison full-text search (pg_trgm + tsvector) et similarité vectorielle dans une seule requête SQL
- **Index IVFFlat/HNSW**: index optimisés pour la recherche de plus proches voisins
- **Coût opérationnel nul**: pas d'infrastructure supplémentaire, pas de synchronisation entre systèmes
- **Volume adapté**: pour le volume de documents d'une organisation (< 100K docs), pgvector est suffisant

## Alternatives Considérées

- **Pinecone**: service managé performant mais coût récurrent et dépendance externe
- **Weaviate/Qdrant**: plus de fonctionnalités vectorielles mais nécessitent un service dédié
- **Elasticsearch**: excellent pour le full-text mais lourd à opérer pour notre cas
- **Full-text PG seul**: suffisant pour la recherche par mots-clés mais pas de recherche sémantique

## État d'implémentation (avril 2026)

- Le schéma Drizzle (`packages/db/src/schema/knowledge.ts`) déclare une colonne `embedding` de type `vector(1536)` sur la table documents.
- Les tables `knowledge_documents` et `knowledge_tags` sont en place avec full-text search (`tsvector`).
- En mode PGlite, `init.ts` patche automatiquement les types `vector()` en `text` et ignore les index HNSW/IVFFlat — le fallback full-text search fonctionne.
- La recherche sémantique par embeddings n'est pas encore câblée côté API (pas d'appel à un service d'embedding à l'écriture).
- L'UI Knowledge Explorer permet la navigation, le filtrage par tags et la visualisation en graphe, mais la recherche reste full-text uniquement.

## Conséquences (cible)

- Les documents de la KB seront vectorisés à l'écriture via un appel à un service d'embedding (OpenAI, Cohere, ou local)
- La recherche combinera score full-text et score cosine similarity avec pondération configurable
- En mode PGlite (dev local), pgvector n'est pas disponible — fallback sur full-text search seul
- L'index IVFFlat nécessite un `REINDEX` après un gros batch d'insertions
