-- Agent-Mesh: peer-to-peer conversations between agents + humans
CREATE TABLE IF NOT EXISTS "agent_conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "title" varchar(500) NOT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'active',
  "mission_id" uuid REFERENCES "missions"("id") ON DELETE SET NULL,
  "created_by_agent_id" uuid REFERENCES "agents"("id") ON DELETE SET NULL,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "metadata" jsonb DEFAULT '{}',
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_agent_conversations_org_status" ON "agent_conversations" ("organisation_id", "status");
CREATE INDEX IF NOT EXISTS "idx_agent_conversations_mission" ON "agent_conversations" ("mission_id");
CREATE INDEX IF NOT EXISTS "idx_agent_conversations_created" ON "agent_conversations" ("created_at");

CREATE TABLE IF NOT EXISTS "agent_conversation_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "agent_conversations"("id") ON DELETE CASCADE,
  "agent_id" uuid REFERENCES "agents"("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users"("id") ON DELETE CASCADE,
  "role" varchar(50) NOT NULL DEFAULT 'participant',
  "joined_at" timestamp with time zone NOT NULL DEFAULT now(),
  "left_at" timestamp with time zone,
  CONSTRAINT "participant_identity_check" CHECK ("agent_id" IS NOT NULL OR "user_id" IS NOT NULL),
  CONSTRAINT "uq_conv_agent" UNIQUE ("conversation_id", "agent_id"),
  CONSTRAINT "uq_conv_user" UNIQUE ("conversation_id", "user_id")
);

CREATE TABLE IF NOT EXISTS "agent_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "agent_conversations"("id") ON DELETE CASCADE,
  "author_agent_id" uuid REFERENCES "agents"("id") ON DELETE SET NULL,
  "author_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "message_type" varchar(50) NOT NULL,
  "body" text NOT NULL,
  "citations" jsonb DEFAULT '[]',
  "parent_id" uuid,
  "metadata" jsonb DEFAULT '{}',
  "edited_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_agent_messages_conv_time" ON "agent_messages" ("conversation_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_agent_messages_author_agent" ON "agent_messages" ("author_agent_id");
CREATE INDEX IF NOT EXISTS "idx_agent_messages_type" ON "agent_messages" ("message_type");
