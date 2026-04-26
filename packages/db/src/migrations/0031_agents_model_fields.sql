-- Catch-up: schema/agents.ts grew model fields after the initial migration
-- was generated. Prod installs reached the same state via manual ALTERs, but
-- fresh PGlite instances (tests, new clones) never applied them. Align here
-- so init.ts produces a schema that matches the Drizzle definitions.
ALTER TABLE "agents" ADD COLUMN IF NOT EXISTS "model_id" varchar(100);
ALTER TABLE "agents" ADD COLUMN IF NOT EXISTS "system_prompt" text;
ALTER TABLE "agents" ADD COLUMN IF NOT EXISTS "model_params" jsonb NOT NULL
  DEFAULT '{"temperature":0.7,"maxTokens":4096}'::jsonb;
