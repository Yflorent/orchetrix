# ADR-006: pgvector pour la Knowledge Base et Recherche Sémantique

**Statut:** Accepté
**Date:** 2026-04-11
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

## Conséquences

- Les documents de la KB sont vectorisés à l'écriture via un appel à un service d'embedding (OpenAI, Cohere, ou local)
- La recherche combine score full-text et score cosine similarity avec pondération configurable
- En mode PGlite (dev local), pgvector n'est pas disponible — fallback sur full-text search seul
- L'index IVFFlat nécessite un `REINDEX` après un gros batch d'insertions
