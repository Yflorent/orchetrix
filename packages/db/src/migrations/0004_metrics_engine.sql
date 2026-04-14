CREATE TABLE IF NOT EXISTS "metrics_raw" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"agent_id" uuid,
	"mission_id" uuid,
	"name" varchar(255) NOT NULL,
	"source" varchar(50) NOT NULL,
	"value" numeric(18, 6) NOT NULL,
	"unit" varchar(50),
	"tags" jsonb DEFAULT '{}'::jsonb,
	"timestamp" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "metrics_hourly" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"agent_id" uuid,
	"name" varchar(255) NOT NULL,
	"source" varchar(50) NOT NULL,
	"bucket_hour" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"sum_value" numeric(24, 6) DEFAULT '0' NOT NULL,
	"min_value" numeric(18, 6) NOT NULL,
	"max_value" numeric(18, 6) NOT NULL,
	"avg_value" numeric(18, 6) NOT NULL,
	"unit" varchar(50),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "metrics_daily" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"agent_id" uuid,
	"name" varchar(255) NOT NULL,
	"source" varchar(50) NOT NULL,
	"bucket_day" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"sum_value" numeric(24, 6) DEFAULT '0' NOT NULL,
	"min_value" numeric(18, 6) NOT NULL,
	"max_value" numeric(18, 6) NOT NULL,
	"avg_value" numeric(18, 6) NOT NULL,
	"unit" varchar(50),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_raw" ADD CONSTRAINT "metrics_raw_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_raw" ADD CONSTRAINT "metrics_raw_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_raw" ADD CONSTRAINT "metrics_raw_mission_id_missions_id_fk" FOREIGN KEY ("mission_id") REFERENCES "public"."missions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_hourly" ADD CONSTRAINT "metrics_hourly_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_hourly" ADD CONSTRAINT "metrics_hourly_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_daily" ADD CONSTRAINT "metrics_daily_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "metrics_daily" ADD CONSTRAINT "metrics_daily_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_raw_org_ts" ON "metrics_raw" USING btree ("organisation_id","timestamp");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_raw_agent_ts" ON "metrics_raw" USING btree ("agent_id","timestamp");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_raw_name_ts" ON "metrics_raw" USING btree ("organisation_id","name","timestamp");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_raw_source" ON "metrics_raw" USING btree ("source","timestamp");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_raw_mission" ON "metrics_raw" USING btree ("mission_id","timestamp");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_hourly_org_bucket" ON "metrics_hourly" USING btree ("organisation_id","bucket_hour");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_hourly_agent_bucket" ON "metrics_hourly" USING btree ("agent_id","bucket_hour");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_hourly_name_bucket" ON "metrics_hourly" USING btree ("organisation_id","name","bucket_hour");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_daily_org_bucket" ON "metrics_daily" USING btree ("organisation_id","bucket_day");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_daily_agent_bucket" ON "metrics_daily" USING btree ("agent_id","bucket_day");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_metrics_daily_name_bucket" ON "metrics_daily" USING btree ("organisation_id","name","bucket_day");
