CREATE TABLE IF NOT EXISTS "integration_installs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider" varchar(20) NOT NULL,
	"external_id" varchar(128) NOT NULL,
	"external_name" varchar(255),
	"access_token" text,
	"bot_user_id" varchar(128),
	"scopes" jsonb DEFAULT '[]'::jsonb,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"installed_by_user_id" uuid,
	"installed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_installs" ADD CONSTRAINT "integration_installs_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_installs" ADD CONSTRAINT "integration_installs_installed_by_user_id_fk" FOREIGN KEY ("installed_by_user_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_integration_installs" ON "integration_installs" USING btree ("organisation_id","provider","external_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_installs_org" ON "integration_installs" USING btree ("organisation_id","provider");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "integration_channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"install_id" uuid,
	"provider" varchar(20) NOT NULL,
	"name" varchar(255) NOT NULL,
	"webhook_url" text,
	"external_channel_id" varchar(128),
	"signing_secret" text,
	"default_channel" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_channels" ADD CONSTRAINT "integration_channels_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_channels" ADD CONSTRAINT "integration_channels_install_id_fk" FOREIGN KEY ("install_id") REFERENCES "integration_installs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_integration_channels_org" ON "integration_channels" USING btree ("organisation_id","provider","enabled");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "integration_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"channel_id" uuid,
	"notification_id" uuid,
	"provider" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'queued' NOT NULL,
	"error_message" text,
	"attempts" jsonb DEFAULT '0'::jsonb NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb,
	"provider_message_id" varchar(255),
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_deliveries" ADD CONSTRAINT "integration_deliveries_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_deliveries" ADD CONSTRAINT "integration_deliveries_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "integration_channels"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_integration_deliveries_org" ON "integration_deliveries" USING btree ("organisation_id","status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_deliveries_channel" ON "integration_deliveries" USING btree ("channel_id","created_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "integration_interactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid,
	"provider" varchar(20) NOT NULL,
	"install_id" uuid,
	"kind" varchar(40) NOT NULL,
	"action" varchar(100),
	"external_user_id" varchar(128),
	"target_type" varchar(40),
	"target_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb,
	"response_status" varchar(20) DEFAULT 'ok',
	"response_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_interactions" ADD CONSTRAINT "integration_interactions_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "integration_interactions" ADD CONSTRAINT "integration_interactions_install_id_fk" FOREIGN KEY ("install_id") REFERENCES "integration_installs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_integration_interactions_org" ON "integration_interactions" USING btree ("organisation_id","provider","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_interactions_target" ON "integration_interactions" USING btree ("target_type","target_id");
