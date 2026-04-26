CREATE TABLE IF NOT EXISTS "mcp_servers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "agent_id" uuid NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
  "name" varchar(255) NOT NULL,
  "url" text NOT NULL,
  "transport" varchar(20) NOT NULL DEFAULT 'stdio',
  "auth_type" varchar(50),
  "auth_config" jsonb DEFAULT '{}',
  "tools" jsonb DEFAULT '[]',
  "resources" jsonb DEFAULT '[]',
  "enabled" boolean NOT NULL DEFAULT true,
  "preset" varchar(50),
  "metadata" jsonb DEFAULT '{}',
  "last_connected_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_mcp_servers_agent" ON "mcp_servers" ("agent_id");
CREATE INDEX IF NOT EXISTS "idx_mcp_servers_org" ON "mcp_servers" ("organisation_id");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_mcp_servers_agent_name" ON "mcp_servers" ("agent_id", "name");
