CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "knowledge_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"title" varchar(500) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"source_type" varchar(50) DEFAULT 'manual' NOT NULL,
	"source_url" text,
	"mime_type" varchar(100),
	"content" text,
	"summary" text,
	"language" varchar(10) DEFAULT 'fr',
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"embedding_model" varchar(100),
	"status" varchar(30) DEFAULT 'pending' NOT NULL,
	"indexed_at" timestamp with time zone,
	"created_by_agent_id" uuid,
	"created_by_user_id" uuid,
	"search_vector" tsvector,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "knowledge_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"token_count" integer,
	"embedding" vector(1536),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "knowledge_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"color" varchar(7) DEFAULT '#6366f1' NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "knowledge_document_tags" (
	"document_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "knowledge_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"share_type" varchar(30) DEFAULT 'organisation' NOT NULL,
	"target_agent_id" uuid,
	"target_user_id" uuid,
	"permission" varchar(20) DEFAULT 'read' NOT NULL,
	"shared_by_agent_id" uuid,
	"shared_by_user_id" uuid,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_created_by_agent_id_agents_id_fk" FOREIGN KEY ("created_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_id_knowledge_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."knowledge_documents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_tags" ADD CONSTRAINT "knowledge_tags_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_document_tags" ADD CONSTRAINT "knowledge_document_tags_document_id_knowledge_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."knowledge_documents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_document_tags" ADD CONSTRAINT "knowledge_document_tags_tag_id_knowledge_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."knowledge_tags"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_shares" ADD CONSTRAINT "knowledge_shares_document_id_knowledge_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."knowledge_documents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_shares" ADD CONSTRAINT "knowledge_shares_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_shares" ADD CONSTRAINT "knowledge_shares_target_agent_id_agents_id_fk" FOREIGN KEY ("target_agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_shares" ADD CONSTRAINT "knowledge_shares_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_shares" ADD CONSTRAINT "knowledge_shares_shared_by_agent_id_agents_id_fk" FOREIGN KEY ("shared_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "knowledge_shares" ADD CONSTRAINT "knowledge_shares_shared_by_user_id_users_id_fk" FOREIGN KEY ("shared_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_knowledge_docs_org_slug" ON "knowledge_documents" USING btree ("organisation_id","slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_docs_org" ON "knowledge_documents" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_docs_status" ON "knowledge_documents" USING btree ("organisation_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_docs_source_type" ON "knowledge_documents" USING btree ("organisation_id","source_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_docs_search" ON "knowledge_documents" USING gin ("search_vector");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_knowledge_chunks_doc_idx" ON "knowledge_chunks" USING btree ("document_id","chunk_index");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_chunks_doc" ON "knowledge_chunks" USING btree ("document_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_chunks_org" ON "knowledge_chunks" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_chunks_embedding" ON "knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_knowledge_tags_org_slug" ON "knowledge_tags" USING btree ("organisation_id","slug");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pk_knowledge_doc_tags" ON "knowledge_document_tags" USING btree ("document_id","tag_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_shares_doc" ON "knowledge_shares" USING btree ("document_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_shares_org" ON "knowledge_shares" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_shares_agent" ON "knowledge_shares" USING btree ("target_agent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_knowledge_shares_user" ON "knowledge_shares" USING btree ("target_user_id");
