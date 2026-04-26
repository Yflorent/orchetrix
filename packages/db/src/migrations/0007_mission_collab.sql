-- ASM-297: Real-time human+agent co-creation (Y.js CRDT storage + chat)

CREATE TABLE IF NOT EXISTS "mission_collab_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mission_id" uuid NOT NULL,
	"state" bytea NOT NULL,
	"version" integer NOT NULL DEFAULT 1,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_collab_snapshots" ADD CONSTRAINT "mission_collab_snapshots_mission_fkey"
		FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_collab_snapshots_mission"
	ON "mission_collab_snapshots" ("mission_id", "version");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "mission_collab_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mission_id" uuid NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"update" bytea NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_collab_updates" ADD CONSTRAINT "mission_collab_updates_mission_fkey"
		FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_collab_updates_mission"
	ON "mission_collab_updates" ("mission_id", "created_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "mission_chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mission_id" uuid NOT NULL,
	"author_user_id" uuid,
	"author_agent_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_chat_messages" ADD CONSTRAINT "mission_chat_messages_mission_fkey"
		FOREIGN KEY ("mission_id") REFERENCES "missions"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_chat_messages" ADD CONSTRAINT "mission_chat_messages_author_user_fkey"
		FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_chat_messages" ADD CONSTRAINT "mission_chat_messages_author_agent_fkey"
		FOREIGN KEY ("author_agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_chat_mission_time"
	ON "mission_chat_messages" ("mission_id", "created_at");
