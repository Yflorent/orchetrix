import {
  eq,
  and,
  desc,
  lt,
  count,
  sql,
  type SQL,
} from "drizzle-orm";
import {
  getDatabase,
  knowledgeDocuments,
  knowledgeChunks,
  knowledgeTags,
  knowledgeDocumentTags,
} from "@orchestrix/db";
import { getEnv } from "../config/env.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CreateDocumentInput {
  organisationId: string;
  title: string;
  slug: string;
  content?: string;
  summary?: string;
  sourceType?: string;
  sourceUrl?: string;
  mimeType?: string;
  language?: string;
  metadata?: Record<string, unknown>;
  tagIds?: string[];
  createdByAgentId?: string;
  createdByUserId?: string;
}

export interface UpdateDocumentInput {
  title?: string;
  slug?: string;
  content?: string;
  summary?: string;
  sourceType?: string;
  sourceUrl?: string;
  mimeType?: string;
  language?: string;
  metadata?: Record<string, unknown>;
  tagIds?: string[];
}

export interface ListDocumentsFilters {
  organisationId: string;
  status?: string;
  sourceType?: string;
  tagIds?: string[];
  createdByAgentId?: string;
  q?: string;
  page?: number;
  limit?: number;
  cursor?: string;
}

export interface SemanticSearchInput {
  organisationId: string;
  query: string;
  tagIds?: string[];
  agentId?: string;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  threshold?: number;
}

export interface RagContextInput {
  organisationId: string;
  query: string;
  agentId?: string;
  tagIds?: string[];
  maxChunks?: number;
  maxTokens?: number;
}

export interface CreateTagInput {
  organisationId: string;
  name: string;
  slug: string;
  color?: string;
  description?: string;
}

// ---------------------------------------------------------------------------
// Chunking
// ---------------------------------------------------------------------------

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

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// ---------------------------------------------------------------------------
// Embeddings
// ---------------------------------------------------------------------------

async function generateEmbedding(text: string): Promise<number[]> {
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

// Batch size chosen to stay under OpenAI rate limits (Tier 1 = 3000 RPM for
// text-embedding-3-small) while keeping a 200-chunk document under ~20s
// instead of the ~200s serial path.
const EMBEDDING_BATCH_SIZE = 10;

async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const results: number[][] = new Array(texts.length);
  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const slice = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const embeddings = await Promise.all(slice.map((t) => generateEmbedding(t)));
    for (let j = 0; j < embeddings.length; j++) {
      results[i + j] = embeddings[j]!;
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Document CRUD
// ---------------------------------------------------------------------------

export async function createDocument(input: CreateDocumentInput) {
  const db = getDatabase();

  return db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(knowledgeDocuments)
      .values({
        organisationId: input.organisationId,
        title: input.title,
        slug: input.slug,
        content: input.content ?? null,
        summary: input.summary ?? null,
        sourceType: input.sourceType ?? "manual",
        sourceUrl: input.sourceUrl ?? null,
        mimeType: input.mimeType ?? null,
        language: input.language ?? "fr",
        metadata: input.metadata ?? {},
        createdByAgentId: input.createdByAgentId ?? null,
        createdByUserId: input.createdByUserId ?? null,
        status: "pending",
      })
      .returning();

    if (input.tagIds && input.tagIds.length > 0) {
      await tx.insert(knowledgeDocumentTags).values(
        input.tagIds.map((tagId) => ({
          documentId: doc!.id,
          tagId,
        })),
      );
    }

    return doc!;
  });
}

export async function getDocument(id: string, organisationId: string) {
  const db = getDatabase();
  const [doc] = await db
    .select()
    .from(knowledgeDocuments)
    .where(
      and(
        eq(knowledgeDocuments.id, id),
        eq(knowledgeDocuments.organisationId, organisationId),
      ),
    )
    .limit(1);

  if (!doc) return null;

  const tags = await db
    .select({ tag: knowledgeTags })
    .from(knowledgeDocumentTags)
    .innerJoin(knowledgeTags, eq(knowledgeDocumentTags.tagId, knowledgeTags.id))
    .where(eq(knowledgeDocumentTags.documentId, id));

  const chunks = await db
    .select({
      id: knowledgeChunks.id,
      chunkIndex: knowledgeChunks.chunkIndex,
      tokenCount: knowledgeChunks.tokenCount,
      metadata: knowledgeChunks.metadata,
    })
    .from(knowledgeChunks)
    .where(eq(knowledgeChunks.documentId, id))
    .orderBy(knowledgeChunks.chunkIndex);

  return {
    ...doc,
    tags: tags.map((t) => t.tag),
    chunks,
  };
}

export async function listDocuments(filters: ListDocumentsFilters) {
  const db = getDatabase();
  const page = filters.page ?? 1;
  const limit = Math.min(filters.limit ?? 50, 200);
  const offset = (page - 1) * limit;

  const conditions: SQL[] = [
    eq(knowledgeDocuments.organisationId, filters.organisationId),
  ];

  if (filters.status) {
    const statuses = filters.status.split(",");
    if (statuses.length === 1) {
      conditions.push(eq(knowledgeDocuments.status, statuses[0]!));
    } else {
      conditions.push(
        sql`${knowledgeDocuments.status} IN (${sql.join(
          statuses.map((s) => sql`${s}`),
          sql`, `,
        )})`,
      );
    }
  }

  if (filters.sourceType) {
    conditions.push(eq(knowledgeDocuments.sourceType, filters.sourceType));
  }

  if (filters.createdByAgentId) {
    conditions.push(
      eq(knowledgeDocuments.createdByAgentId, filters.createdByAgentId),
    );
  }

  if (filters.q) {
    const tsQuery = filters.q
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9À-ÿ_.-]/g, ""))
      .filter(Boolean)
      .join(" & ");
    if (tsQuery) {
      conditions.push(
        sql`${knowledgeDocuments.searchVector} @@ to_tsquery('simple', ${tsQuery})`,
      );
    }
  }

  if (filters.tagIds && filters.tagIds.length > 0) {
    conditions.push(
      sql`${knowledgeDocuments.id} IN (
        SELECT document_id FROM knowledge_document_tags
        WHERE tag_id IN (${sql.join(
          filters.tagIds.map((t) => sql`${t}`),
          sql`, `,
        )})
      )`,
    );
  }

  if (filters.cursor) {
    conditions.push(lt(knowledgeDocuments.createdAt, new Date(filters.cursor)));
  }

  const where = and(...conditions);

  const [items, countResult] = await Promise.all([
    db
      .select()
      .from(knowledgeDocuments)
      .where(where)
      .orderBy(desc(knowledgeDocuments.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(knowledgeDocuments).where(where),
  ]);

  const total = countResult[0]?.total ?? 0;

  return {
    data: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(Number(total) / limit),
    },
  };
}

export async function updateDocument(
  id: string,
  organisationId: string,
  input: UpdateDocumentInput,
) {
  const db = getDatabase();

  return db.transaction(async (tx) => {
    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) values.title = input.title;
    if (input.slug !== undefined) values.slug = input.slug;
    if (input.content !== undefined) values.content = input.content;
    if (input.summary !== undefined) values.summary = input.summary;
    if (input.sourceType !== undefined) values.sourceType = input.sourceType;
    if (input.sourceUrl !== undefined) values.sourceUrl = input.sourceUrl;
    if (input.mimeType !== undefined) values.mimeType = input.mimeType;
    if (input.language !== undefined) values.language = input.language;
    if (input.metadata !== undefined) values.metadata = input.metadata;

    if (input.content !== undefined) {
      values.status = "pending";
      values.indexedAt = null;
      values.chunkCount = 0;
    }

    const [updated] = await tx
      .update(knowledgeDocuments)
      .set(values)
      .where(
        and(
          eq(knowledgeDocuments.id, id),
          eq(knowledgeDocuments.organisationId, organisationId),
        ),
      )
      .returning();

    if (!updated) return null;

    if (input.tagIds !== undefined) {
      await tx
        .delete(knowledgeDocumentTags)
        .where(eq(knowledgeDocumentTags.documentId, id));

      if (input.tagIds.length > 0) {
        await tx.insert(knowledgeDocumentTags).values(
          input.tagIds.map((tagId) => ({
            documentId: id,
            tagId,
          })),
        );
      }
    }

    if (input.content !== undefined) {
      await tx
        .delete(knowledgeChunks)
        .where(eq(knowledgeChunks.documentId, id));
    }

    return updated;
  });
}

export async function deleteDocument(id: string, organisationId: string) {
  const db = getDatabase();
  const deleted = await db
    .delete(knowledgeDocuments)
    .where(
      and(
        eq(knowledgeDocuments.id, id),
        eq(knowledgeDocuments.organisationId, organisationId),
      ),
    )
    .returning();
  return deleted.length > 0;
}

// ---------------------------------------------------------------------------
// Indexing (chunk + embed)
// ---------------------------------------------------------------------------

export async function indexDocument(id: string, organisationId: string) {
  const db = getDatabase();
  const env = getEnv();

  const [doc] = await db
    .select()
    .from(knowledgeDocuments)
    .where(
      and(
        eq(knowledgeDocuments.id, id),
        eq(knowledgeDocuments.organisationId, organisationId),
      ),
    )
    .limit(1);

  if (!doc) return null;
  if (!doc.content) return null;

  const chunkTexts = chunkText(
    doc.content,
    env.KNOWLEDGE_CHUNK_SIZE,
    env.KNOWLEDGE_CHUNK_OVERLAP,
  );

  const embeddings = await generateEmbeddings(chunkTexts);

  await db.transaction(async (tx) => {
    await tx
      .delete(knowledgeChunks)
      .where(eq(knowledgeChunks.documentId, id));

    if (chunkTexts.length > 0) {
      await tx.insert(knowledgeChunks).values(
        chunkTexts.map((text, i) => ({
          documentId: id,
          organisationId,
          chunkIndex: i,
          content: text,
          tokenCount: estimateTokens(text),
          embedding: embeddings[i]!,
          metadata: {},
        })),
      );
    }

    const tsContent = `${doc.title} ${doc.content}`;

    await tx
      .update(knowledgeDocuments)
      .set({
        status: "indexed",
        chunkCount: chunkTexts.length,
        embeddingModel: env.EMBEDDING_MODEL,
        indexedAt: new Date(),
        updatedAt: new Date(),
        searchVector: sql`to_tsvector('simple', ${tsContent})`,
      })
      .where(eq(knowledgeDocuments.id, id));
  });

  return { chunkCount: chunkTexts.length };
}

// ---------------------------------------------------------------------------
// Semantic Search
// ---------------------------------------------------------------------------

export async function semanticSearch(input: SemanticSearchInput) {
  const db = getDatabase();
  const limit = Math.min(input.limit ?? 10, 50);
  const threshold = input.threshold ?? 0.3;

  const queryEmbedding = await generateEmbedding(input.query);
  const embeddingStr = `[${queryEmbedding.join(",")}]`;

  const conditions: SQL[] = [
    eq(knowledgeChunks.organisationId, input.organisationId),
  ];

  if (input.tagIds && input.tagIds.length > 0) {
    conditions.push(
      sql`${knowledgeChunks.documentId} IN (
        SELECT document_id FROM knowledge_document_tags
        WHERE tag_id IN (${sql.join(
          input.tagIds.map((t) => sql`${t}`),
          sql`, `,
        )})
      )`,
    );
  }

  if (input.agentId) {
    conditions.push(
      sql`(
        ${knowledgeChunks.documentId} IN (
          SELECT id FROM knowledge_documents
          WHERE created_by_agent_id = ${input.agentId}
        )
        OR ${knowledgeChunks.documentId} IN (
          SELECT document_id FROM knowledge_shares
          WHERE target_agent_id = ${input.agentId}
          AND (expires_at IS NULL OR expires_at > NOW())
        )
      )`,
    );
  }

  if (input.fromDate) {
    conditions.push(
      sql`${knowledgeChunks.documentId} IN (
        SELECT id FROM knowledge_documents WHERE created_at >= ${input.fromDate}
      )`,
    );
  }

  if (input.toDate) {
    conditions.push(
      sql`${knowledgeChunks.documentId} IN (
        SELECT id FROM knowledge_documents WHERE created_at <= ${input.toDate}
      )`,
    );
  }

  const where = and(...conditions);

  const results = await db.execute(sql`
    SELECT
      kc.id,
      kc.document_id,
      kc.chunk_index,
      kc.content,
      kc.token_count,
      kc.metadata,
      kd.title AS document_title,
      kd.slug AS document_slug,
      1 - (kc.embedding <=> ${embeddingStr}::vector) AS similarity
    FROM knowledge_chunks kc
    INNER JOIN knowledge_documents kd ON kd.id = kc.document_id
    WHERE ${where}
      AND kd.status = 'indexed'
      AND 1 - (kc.embedding <=> ${embeddingStr}::vector) >= ${threshold}
    ORDER BY kc.embedding <=> ${embeddingStr}::vector ASC
    LIMIT ${limit}
  `);

  return results as unknown as Record<string, unknown>[];
}

// ---------------------------------------------------------------------------
// RAG Context
// ---------------------------------------------------------------------------

export async function ragContext(input: RagContextInput) {
  const maxChunks = input.maxChunks ?? 10;
  const maxTokens = input.maxTokens ?? 4000;

  const searchResults = await semanticSearch({
    organisationId: input.organisationId,
    query: input.query,
    agentId: input.agentId,
    tagIds: input.tagIds,
    limit: maxChunks * 2,
    threshold: 0.2,
  });

  const rows = searchResults as Record<string, unknown>[];

  const chunks: Array<{
    documentId: string;
    documentTitle: string;
    chunkIndex: number;
    content: string;
    tokenCount: number;
    similarity: number;
  }> = [];

  let totalTokens = 0;
  for (const row of rows as Record<string, unknown>[]) {
    const tokenCount = (row.token_count as number) ?? estimateTokens(row.content as string);
    if (totalTokens + tokenCount > maxTokens) break;
    if (chunks.length >= maxChunks) break;

    chunks.push({
      documentId: row.document_id as string,
      documentTitle: row.document_title as string,
      chunkIndex: row.chunk_index as number,
      content: row.content as string,
      tokenCount,
      similarity: Number(row.similarity),
    });
    totalTokens += tokenCount;
  }

  const context = chunks
    .map(
      (c) =>
        `[Source: ${c.documentTitle}]\n${c.content}`,
    )
    .join("\n\n---\n\n");

  return {
    context,
    chunks,
    totalTokens,
    totalChunks: chunks.length,
  };
}

// ---------------------------------------------------------------------------
// Tags CRUD
// ---------------------------------------------------------------------------

export async function createTag(input: CreateTagInput) {
  const db = getDatabase();
  const [tag] = await db
    .insert(knowledgeTags)
    .values({
      organisationId: input.organisationId,
      name: input.name,
      slug: input.slug,
      color: input.color ?? "#6366f1",
      description: input.description ?? null,
    })
    .returning();
  return tag!;
}

export async function listTags(organisationId: string) {
  const db = getDatabase();
  return db
    .select()
    .from(knowledgeTags)
    .where(eq(knowledgeTags.organisationId, organisationId))
    .orderBy(knowledgeTags.name);
}

export async function getTag(id: string, organisationId: string) {
  const db = getDatabase();
  const [tag] = await db
    .select()
    .from(knowledgeTags)
    .where(
      and(
        eq(knowledgeTags.id, id),
        eq(knowledgeTags.organisationId, organisationId),
      ),
    )
    .limit(1);
  return tag ?? null;
}

export async function updateTag(
  id: string,
  organisationId: string,
  input: Partial<Pick<CreateTagInput, "name" | "slug" | "color" | "description">>,
) {
  const db = getDatabase();
  const values: Record<string, unknown> = {};
  if (input.name !== undefined) values.name = input.name;
  if (input.slug !== undefined) values.slug = input.slug;
  if (input.color !== undefined) values.color = input.color;
  if (input.description !== undefined) values.description = input.description;

  const [updated] = await db
    .update(knowledgeTags)
    .set(values)
    .where(
      and(
        eq(knowledgeTags.id, id),
        eq(knowledgeTags.organisationId, organisationId),
      ),
    )
    .returning();
  return updated ?? null;
}

export async function deleteTag(id: string, organisationId: string) {
  const db = getDatabase();
  const deleted = await db
    .delete(knowledgeTags)
    .where(
      and(
        eq(knowledgeTags.id, id),
        eq(knowledgeTags.organisationId, organisationId),
      ),
    )
    .returning();
  return deleted.length > 0;
}

// ---------------------------------------------------------------------------
// Document Chunks (read-only, managed by indexing)
// ---------------------------------------------------------------------------

export async function getDocumentChunks(documentId: string) {
  const db = getDatabase();
  return db
    .select({
      id: knowledgeChunks.id,
      chunkIndex: knowledgeChunks.chunkIndex,
      content: knowledgeChunks.content,
      tokenCount: knowledgeChunks.tokenCount,
      metadata: knowledgeChunks.metadata,
      createdAt: knowledgeChunks.createdAt,
    })
    .from(knowledgeChunks)
    .where(eq(knowledgeChunks.documentId, documentId))
    .orderBy(knowledgeChunks.chunkIndex);
}
