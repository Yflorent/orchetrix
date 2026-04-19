CREATE TABLE IF NOT EXISTS "searchable_chunks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "source_type" varchar(30) NOT NULL,
  "source_id" uuid NOT NULL,
  "parent_id" uuid,
  "chunk_index" integer NOT NULL DEFAULT 0,
  "title" varchar(500),
  "content" text NOT NULL,
  "token_count" integer,
  "embedding" vector(1536),
  "search_vector" tsvector,
  "metadata" jsonb DEFAULT '{}',
  "source_created_at" timestamp with time zone,
  "indexed_at" timestamp with time zone DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sc_source" ON "searchable_chunks" ("source_id", "chunk_index");
CREATE INDEX IF NOT EXISTS "idx_sc_org_type" ON "searchable_chunks" ("organisation_id", "source_type");
CREATE INDEX IF NOT EXISTS "idx_sc_parent" ON "searchable_chunks" ("parent_id");
CREATE INDEX IF NOT EXISTS "idx_sc_org_time" ON "searchable_chunks" ("organisation_id", "source_created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_sc_search" ON "searchable_chunks" USING gin ("search_vector");
CREATE INDEX IF NOT EXISTS "idx_sc_embedding" ON "searchable_chunks" USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);
