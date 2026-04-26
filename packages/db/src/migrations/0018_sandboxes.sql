CREATE TABLE IF NOT EXISTS "organisation_sandboxes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "source_organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE RESTRICT,
  "name" varchar(255) NOT NULL,
  "slug" varchar(100) NOT NULL UNIQUE,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "expires_at" timestamp with time zone NOT NULL,
  "max_agents" integer NOT NULL DEFAULT 5,
  "max_missions" integer NOT NULL DEFAULT 20,
  "config" jsonb NOT NULL DEFAULT '{}',
  "created_by_user_id" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "idx_sandboxes_org" ON "organisation_sandboxes" ("organisation_id");
CREATE INDEX IF NOT EXISTS "idx_sandboxes_source_org" ON "organisation_sandboxes" ("source_organisation_id");
CREATE INDEX IF NOT EXISTS "idx_sandboxes_status" ON "organisation_sandboxes" ("status");
CREATE INDEX IF NOT EXISTS "idx_sandboxes_expires_at" ON "organisation_sandboxes" ("expires_at");
