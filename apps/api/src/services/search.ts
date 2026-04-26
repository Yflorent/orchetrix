import { eq, and, sql, type SQL } from "drizzle-orm";
import { getDatabase, searchableChunks } from "@orchestrix/db";
import { getEnv } from "../config/env.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SourceType = "mission" | "comment" | "approval" | "audit" | "document";

export interface UpsertChunkInput {
  organisationId: string;
  sourceType: SourceType;
  sourceId: string;
  parentId?: string | null;
  chunkIndex?: number;
  title?: string;
  content: string;
  metadata?: Record<string, unknown>;
  sourceCreatedAt?: Date | null;
}

export interface SearchInput {
  organisationId: string;
  query: string;
  sourceTypes?: SourceType[];
  fromDate?: string;
  toDate?: string;
  limit?: number;
  mode?: "hybrid" | "semantic" | "text";
}

export interface SearchResult {
  id: string;
  sourceType: SourceType;
  sourceId: string;
  parentId: string | null;
  title: string;
  snippet: string;
  score: number;
  metadata: Record<string, unknown>;
  sourceCreatedAt: string | null;
}

export interface SearchResponse {
  results: SearchResult[];
  query: string;
  totalEstimate: number;
  searchTimeMs: number;
  /** Actual mode used — may differ from `input.mode` when embeddings are
   * unavailable (PGlite without pgvector, or OpenAI key missing) and we fall
   * back to text search. */
  mode: "hybrid" | "semantic" | "text";
  /** When present, the UI should surface this message so the user knows why
   * semantic quality may be lower than expected. */
  fallbackReason?: string;
}

/**
 * Returns true when embeddings + pgvector are both live. Hybrid/semantic modes
 * need both — if either is missing we fall back to text search.
 */
function isEmbeddingSearchAvailable(): { ok: true } | { ok: false; reason: string } {
  const env = getEnv();
  if (env.DATABASE_MODE === "pglite") {
    return { ok: false, reason: "pgvector not available in PGlite — using text search" };
  }
  if (env.EMBEDDING_PROVIDER === "openai" && !env.OPENAI_API_KEY) {
    return { ok: false, reason: "OPENAI_API_KEY not set — using text search" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Embeddings (shared with knowledge service)
// ---------------------------------------------------------------------------

export async function generateEmbedding(text: string): Promise<number[]> {
  const env = getEnv();

  if (env.EMBEDDING_PROVIDER === "mock") {
    const dim = env.EMBEDDING_DIMENSIONS;
    const vec = new Array(dim);
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash * 31 + text.charCodeAt(i)) | 0;
    }
    for (let i = 0; i < dim; i++) {
      hash = (hash * 1103515245 + 12345) | 0;
      vec[i] = ((hash >>> 16) & 0x7fff) / 0x7fff - 0.5;
    }
    let norm = 0;
    for (let i = 0; i < dim; i++) norm += vec[i]! * vec[i]!;
    norm = Math.sqrt(norm);
    for (let i = 0; i < dim; i++) vec[i] = vec[i]! / norm;
    return vec;
  }

  if (!env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY required for embedding generation");
  }

  const resp = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.EMBEDDING_MODEL,
      input: text,
      dimensions: env.EMBEDDING_DIMENSIONS,
    }),
  });

  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Embedding API error ${resp.status}: ${body}`);
  }

  const json = (await resp.json()) as {
    data: Array<{ embedding: number[] }>;
  };
  return json.data[0]!.embedding;
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function chunkText(text: string, chunkSize: number, overlap: number): string[] {
  if (!text || text.length === 0) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + chunkSize, text.length);
    if (end < text.length) {
      const breakpoints = ["\n\n", "\n", ". ", " "];
      for (const bp of breakpoints) {
        const lastBp = text.lastIndexOf(bp, end);
        if (lastBp > start + chunkSize * 0.5) {
          end = lastBp + bp.length;
          break;
        }
      }
    }
    chunks.push(text.slice(start, end).trim());
    start = end - overlap;
    if (start >= text.length) break;
  }
  return chunks.filter((c) => c.length > 0);
}

// ---------------------------------------------------------------------------
// Upsert chunks into searchable_chunks
// ---------------------------------------------------------------------------

export async function upsertSearchChunks(inputs: UpsertChunkInput[]): Promise<void> {
  if (inputs.length === 0) return;
  const db = getDatabase();

  const values = inputs.map((input) => ({
    organisationId: input.organisationId,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    parentId: input.parentId ?? null,
    chunkIndex: input.chunkIndex ?? 0,
    title: input.title ?? null,
    content: input.content,
    tokenCount: estimateTokens(input.content),
    metadata: input.metadata ?? {},
    sourceCreatedAt: input.sourceCreatedAt ?? null,
    searchVector: sql`to_tsvector('simple', ${input.content})`,
  }));

  for (const val of values) {
    await db
      .insert(searchableChunks)
      .values(val)
      .onConflictDoUpdate({
        target: [searchableChunks.sourceId, searchableChunks.chunkIndex],
        set: {
          title: val.title,
          content: val.content,
          tokenCount: val.tokenCount,
          metadata: val.metadata,
          searchVector: val.searchVector,
          indexedAt: sql`now()`,
        },
      });
  }
}

export async function upsertEntityChunks(
  organisationId: string,
  sourceType: SourceType,
  sourceId: string,
  title: string,
  content: string,
  opts?: {
    parentId?: string | null;
    metadata?: Record<string, unknown>;
    sourceCreatedAt?: Date | null;
  },
): Promise<void> {
  const env = getEnv();

  if (sourceType === "document") {
    const chunkTexts = chunkText(content, env.KNOWLEDGE_CHUNK_SIZE, env.KNOWLEDGE_CHUNK_OVERLAP);
    const inputs: UpsertChunkInput[] = chunkTexts.map((text, i) => ({
      organisationId,
      sourceType,
      sourceId,
      parentId: opts?.parentId ?? null,
      chunkIndex: i,
      title,
      content: text,
      metadata: opts?.metadata ?? {},
      sourceCreatedAt: opts?.sourceCreatedAt ?? null,
    }));
    await upsertSearchChunks(inputs);
  } else {
    await upsertSearchChunks([{
      organisationId,
      sourceType,
      sourceId,
      parentId: opts?.parentId ?? null,
      chunkIndex: 0,
      title,
      content,
      metadata: opts?.metadata ?? {},
      sourceCreatedAt: opts?.sourceCreatedAt ?? null,
    }]);
  }
}

export async function embedChunk(sourceId: string, chunkIndex: number): Promise<void> {
  const db = getDatabase();

  const [chunk] = await db
    .select({ id: searchableChunks.id, content: searchableChunks.content })
    .from(searchableChunks)
    .where(
      and(
        eq(searchableChunks.sourceId, sourceId),
        eq(searchableChunks.chunkIndex, chunkIndex),
      ),
    )
    .limit(1);

  if (!chunk) return;

  const embedding = await generateEmbedding(chunk.content);

  await db
    .update(searchableChunks)
    .set({ embedding, indexedAt: new Date() })
    .where(eq(searchableChunks.id, chunk.id));
}

export async function embedAllChunksForSource(sourceId: string): Promise<number> {
  const db = getDatabase();

  const chunks = await db
    .select({
      id: searchableChunks.id,
      content: searchableChunks.content,
      chunkIndex: searchableChunks.chunkIndex,
    })
    .from(searchableChunks)
    .where(eq(searchableChunks.sourceId, sourceId))
    .orderBy(searchableChunks.chunkIndex);

  for (const chunk of chunks) {
    const embedding = await generateEmbedding(chunk.content);
    await db
      .update(searchableChunks)
      .set({ embedding, indexedAt: new Date() })
      .where(eq(searchableChunks.id, chunk.id));
  }

  return chunks.length;
}

export async function deleteSearchChunks(sourceId: string): Promise<void> {
  const db = getDatabase();
  await db.delete(searchableChunks).where(eq(searchableChunks.sourceId, sourceId));
}

// ---------------------------------------------------------------------------
// Hybrid Search
// ---------------------------------------------------------------------------

function generateSnippet(content: string, maxLen = 200): string {
  if (content.length <= maxLen) return content;
  return content.slice(0, maxLen).trimEnd() + "…";
}

export async function search(input: SearchInput): Promise<SearchResponse> {
  const db = getDatabase();
  const env = getEnv();
  const startTime = Date.now();

  const limit = Math.min(input.limit ?? 20, 50);
  const requestedMode = input.mode ?? "hybrid";
  let mode: "hybrid" | "semantic" | "text" = requestedMode;
  let fallbackReason: string | undefined;
  if (requestedMode !== "text") {
    const embeddings = isEmbeddingSearchAvailable();
    if (!embeddings.ok) {
      mode = "text";
      fallbackReason = embeddings.reason;
    }
  }
  const semanticWeight = env.SEARCH_SEMANTIC_WEIGHT;
  const threshold = env.SEARCH_SIMILARITY_THRESHOLD;

  const typeFilter = input.sourceTypes && input.sourceTypes.length > 0
    ? sql`AND sc.source_type = ANY(ARRAY[${sql.join(input.sourceTypes.map((t) => sql`${t}`), sql`, `)}]::varchar[])`
    : sql``;

  const dateFilters: SQL[] = [];
  if (input.fromDate) {
    dateFilters.push(sql`AND sc.source_created_at >= ${input.fromDate}::timestamptz`);
  }
  if (input.toDate) {
    dateFilters.push(sql`AND sc.source_created_at <= ${input.toDate}::timestamptz`);
  }
  const dateFilter = dateFilters.length > 0
    ? sql.join(dateFilters, sql` `)
    : sql``;

  let rows: Record<string, unknown>[];

  if (mode === "text") {
    const tsQuery = input.query
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9À-ÿ_.-]/g, ""))
      .filter(Boolean)
      .join(" & ");

    if (!tsQuery) {
      return {
        results: [],
        query: input.query,
        totalEstimate: 0,
        searchTimeMs: 0,
        mode,
        ...(fallbackReason ? { fallbackReason } : {}),
      };
    }

    rows = (await db.execute(sql`
      SELECT
        sc.id, sc.source_type, sc.source_id, sc.parent_id,
        sc.title, sc.content, sc.metadata, sc.source_created_at,
        ts_rank_cd(sc.search_vector, plainto_tsquery('simple', ${input.query})) AS score
      FROM searchable_chunks sc
      WHERE sc.organisation_id = ${input.organisationId}
        AND sc.search_vector @@ plainto_tsquery('simple', ${input.query})
        ${typeFilter}
        ${dateFilter}
      ORDER BY score DESC
      LIMIT ${limit}
    `)) as unknown as Record<string, unknown>[];
  } else if (mode === "semantic") {
    const queryEmbedding = await generateEmbedding(input.query);
    const embeddingStr = `[${queryEmbedding.join(",")}]`;

    rows = (await db.execute(sql`
      SELECT
        sc.id, sc.source_type, sc.source_id, sc.parent_id,
        sc.title, sc.content, sc.metadata, sc.source_created_at,
        1 - (sc.embedding <=> ${embeddingStr}::vector) AS score
      FROM searchable_chunks sc
      WHERE sc.organisation_id = ${input.organisationId}
        AND sc.embedding IS NOT NULL
        AND 1 - (sc.embedding <=> ${embeddingStr}::vector) >= ${threshold}
        ${typeFilter}
        ${dateFilter}
      ORDER BY sc.embedding <=> ${embeddingStr}::vector ASC
      LIMIT ${limit}
    `)) as unknown as Record<string, unknown>[];
  } else {
    const queryEmbedding = await generateEmbedding(input.query);
    const embeddingStr = `[${queryEmbedding.join(",")}]`;

    rows = (await db.execute(sql`
      WITH semantic AS (
        SELECT
          sc.id, sc.source_type, sc.source_id, sc.parent_id,
          sc.title, sc.content, sc.metadata, sc.source_created_at,
          1 - (sc.embedding <=> ${embeddingStr}::vector) AS vector_score
        FROM searchable_chunks sc
        WHERE sc.organisation_id = ${input.organisationId}
          AND sc.embedding IS NOT NULL
          ${typeFilter}
          ${dateFilter}
        ORDER BY sc.embedding <=> ${embeddingStr}::vector ASC
        LIMIT 100
      ),
      fulltext AS (
        SELECT
          sc.id,
          ts_rank_cd(sc.search_vector, plainto_tsquery('simple', ${input.query})) AS text_score
        FROM searchable_chunks sc
        WHERE sc.organisation_id = ${input.organisationId}
          AND sc.search_vector @@ plainto_tsquery('simple', ${input.query})
          ${typeFilter}
      )
      SELECT
        s.*,
        COALESCE(f.text_score, 0) AS text_score,
        (${semanticWeight} * s.vector_score + ${1 - semanticWeight} * COALESCE(f.text_score, 0)) AS score
      FROM semantic s
      LEFT JOIN fulltext f ON f.id = s.id
      WHERE s.vector_score > ${threshold}
      ORDER BY score DESC
      LIMIT ${limit}
    `)) as unknown as Record<string, unknown>[];
  }

  // Drizzle's db.execute returns { rows: [...] } on PGlite and postgres-js,
  // but older signatures returned the array directly. Normalise here.
  const rowArray: Record<string, unknown>[] = Array.isArray(rows)
    ? rows
    : ((rows as unknown as { rows?: Record<string, unknown>[] }).rows ?? []);

  const seen = new Set<string>();
  const results: SearchResult[] = [];

  for (const row of rowArray) {
    const groupKey = `${row.source_type}:${row.parent_id ?? row.source_id}`;
    if (seen.has(groupKey)) continue;
    seen.add(groupKey);

    results.push({
      id: row.id as string,
      sourceType: row.source_type as SourceType,
      sourceId: row.source_id as string,
      parentId: (row.parent_id as string) ?? null,
      title: (row.title as string) ?? "",
      snippet: generateSnippet(row.content as string),
      score: Number(row.score),
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      sourceCreatedAt: row.source_created_at ? String(row.source_created_at) : null,
    });
  }

  return {
    results,
    query: input.query,
    totalEstimate: results.length,
    searchTimeMs: Date.now() - startTime,
    mode,
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}
