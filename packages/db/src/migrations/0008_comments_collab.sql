-- Extend mission_comments with edit/delete tracking
ALTER TABLE "mission_comments" ADD COLUMN IF NOT EXISTS "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mission_comments" ADD COLUMN IF NOT EXISTS "edit_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mission_comments" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_comments_parent" ON "mission_comments" ("parent_id");--> statement-breakpoint

-- Edit history for comments
CREATE TABLE IF NOT EXISTS "mission_comment_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comment_id" uuid NOT NULL,
	"previous_body" text NOT NULL,
	"edited_by_user_id" uuid,
	"edited_by_agent_id" uuid,
	"edited_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_edits" ADD CONSTRAINT "mission_comment_edits_comment_id_fkey"
		FOREIGN KEY ("comment_id") REFERENCES "mission_comments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_edits" ADD CONSTRAINT "mission_comment_edits_edited_by_user_fkey"
		FOREIGN KEY ("edited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_edits" ADD CONSTRAINT "mission_comment_edits_edited_by_agent_fkey"
		FOREIGN KEY ("edited_by_agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_comment_edits_comment"
	ON "mission_comment_edits" ("comment_id", "edited_at");
--> statement-breakpoint

-- Reactions on comments
CREATE TABLE IF NOT EXISTS "mission_comment_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comment_id" uuid NOT NULL,
	"emoji" varchar(32) NOT NULL,
	"reactor_user_id" uuid,
	"reactor_agent_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_reactions" ADD CONSTRAINT "mission_comment_reactions_comment_id_fkey"
		FOREIGN KEY ("comment_id") REFERENCES "mission_comments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_reactions" ADD CONSTRAINT "mission_comment_reactions_reactor_user_fkey"
		FOREIGN KEY ("reactor_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_reactions" ADD CONSTRAINT "mission_comment_reactions_reactor_agent_fkey"
		FOREIGN KEY ("reactor_agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_comment_reactions_user"
	ON "mission_comment_reactions" ("comment_id", "emoji", "reactor_user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_comment_reactions_agent"
	ON "mission_comment_reactions" ("comment_id", "emoji", "reactor_agent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_comment_reactions_comment"
	ON "mission_comment_reactions" ("comment_id");
--> statement-breakpoint

-- Mentions on comments
CREATE TABLE IF NOT EXISTS "mission_comment_mentions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comment_id" uuid NOT NULL,
	"mentioned_user_id" uuid,
	"mentioned_agent_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_mentions" ADD CONSTRAINT "mission_comment_mentions_comment_id_fkey"
		FOREIGN KEY ("comment_id") REFERENCES "mission_comments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_mentions" ADD CONSTRAINT "mission_comment_mentions_user_fkey"
		FOREIGN KEY ("mentioned_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "mission_comment_mentions" ADD CONSTRAINT "mission_comment_mentions_agent_fkey"
		FOREIGN KEY ("mentioned_agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_comment_mentions_comment"
	ON "mission_comment_mentions" ("comment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_comment_mentions_user"
	ON "mission_comment_mentions" ("mentioned_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_comment_mentions_agent"
	ON "mission_comment_mentions" ("mentioned_agent_id");
