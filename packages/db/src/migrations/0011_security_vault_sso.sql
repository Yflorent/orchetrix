CREATE TABLE IF NOT EXISTS "vault_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" varchar(20) NOT NULL DEFAULT 'active',
	"wrapped_key" text NOT NULL,
	"wrap_iv" text NOT NULL,
	"wrap_tag" text NOT NULL,
	"algorithm" varchar(32) NOT NULL DEFAULT 'aes-256-gcm',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "vault_keys" ADD CONSTRAINT "vault_keys_organisation_fk"
		FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_vault_keys_org_version" ON "vault_keys" ("organisation_id", "version");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vault_keys_status" ON "vault_keys" ("organisation_id", "status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "vault_secrets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"scope" varchar(64) NOT NULL,
	"name" varchar(255) NOT NULL,
	"key_version" integer NOT NULL,
	"wrapped_dek" text NOT NULL,
	"dek_iv" text NOT NULL,
	"dek_tag" text NOT NULL,
	"ciphertext" text NOT NULL,
	"iv" text NOT NULL,
	"auth_tag" text NOT NULL,
	"metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"rotated_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "vault_secrets" ADD CONSTRAINT "vault_secrets_organisation_fk"
		FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_vault_secrets_org_scope_name" ON "vault_secrets" ("organisation_id", "scope", "name");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vault_secrets_scope" ON "vault_secrets" ("organisation_id", "scope");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vault_secrets_expires" ON "vault_secrets" ("expires_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sso_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"slug" varchar(64) NOT NULL,
	"display_name" varchar(255) NOT NULL,
	"kind" varchar(16) NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"config" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"default_role" varchar(50) NOT NULL DEFAULT 'member',
	"auto_provision" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_providers" ADD CONSTRAINT "sso_providers_organisation_fk"
		FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sso_providers_org_slug" ON "sso_providers" ("organisation_id", "slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sso_providers_org" ON "sso_providers" ("organisation_id", "enabled");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sso_identity_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"attribute" varchar(128) NOT NULL,
	"match_value" varchar(255) NOT NULL,
	"role" varchar(50) NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_identity_mappings" ADD CONSTRAINT "sso_identity_mappings_organisation_fk"
		FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_identity_mappings" ADD CONSTRAINT "sso_identity_mappings_provider_fk"
		FOREIGN KEY ("provider_id") REFERENCES "sso_providers"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sso_mapping_unique" ON "sso_identity_mappings" ("provider_id", "attribute", "match_value", "role");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sso_mappings_provider" ON "sso_identity_mappings" ("provider_id", "priority");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sso_flow_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"state" varchar(128) NOT NULL UNIQUE,
	"nonce" varchar(128),
	"redirect_uri" text,
	"code_verifier" text,
	"consumed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_flow_states" ADD CONSTRAINT "sso_flow_states_provider_fk"
		FOREIGN KEY ("provider_id") REFERENCES "sso_providers"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_sso_flow_states_expires" ON "sso_flow_states" ("expires_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sso_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"subject" varchar(255) NOT NULL,
	"raw_attributes" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_identities" ADD CONSTRAINT "sso_identities_organisation_fk"
		FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_identities" ADD CONSTRAINT "sso_identities_provider_fk"
		FOREIGN KEY ("provider_id") REFERENCES "sso_providers"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

DO $$ BEGIN
	ALTER TABLE "sso_identities" ADD CONSTRAINT "sso_identities_user_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_sso_identity_provider_subject" ON "sso_identities" ("provider_id", "subject");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sso_identities_user" ON "sso_identities" ("user_id");
