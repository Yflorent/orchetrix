CREATE TABLE IF NOT EXISTS "email_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"notification_id" uuid,
	"recipient_user_id" uuid,
	"recipient_email" varchar(320) NOT NULL,
	"subject" varchar(998) NOT NULL,
	"template_key" varchar(100) NOT NULL,
	"provider" varchar(20) NOT NULL,
	"status" varchar(20) DEFAULT 'queued' NOT NULL,
	"provider_message_id" varchar(255),
	"error_message" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"digest_bucket" varchar(50),
	"sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"clicked_at" timestamp with time zone,
	"bounced_at" timestamp with time zone,
	"complained_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_notification_id_fk" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_recipient_user_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_email_deliveries_org_status" ON "email_deliveries" USING btree ("organisation_id","status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_deliveries_notif" ON "email_deliveries" USING btree ("notification_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_deliveries_user" ON "email_deliveries" USING btree ("recipient_user_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_deliveries_provider_msg" ON "email_deliveries" USING btree ("provider","provider_message_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "email_unsubscribes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organisation_id" uuid,
	"scope" varchar(20) DEFAULT 'all' NOT NULL,
	"event_type" varchar(100),
	"reason" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_unsubscribes" ADD CONSTRAINT "email_unsubscribes_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_unsubscribes" ADD CONSTRAINT "email_unsubscribes_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_email_unsub" ON "email_unsubscribes" USING btree ("user_id","organisation_id","scope","event_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_unsub_user" ON "email_unsubscribes" USING btree ("user_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "email_digest_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"cadence" varchar(20) DEFAULT 'instant' NOT NULL,
	"hour_of_day_utc" varchar(5) DEFAULT '08:00' NOT NULL,
	"day_of_week" varchar(10) DEFAULT 'monday' NOT NULL,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_digest_preferences" ADD CONSTRAINT "email_digest_preferences_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_digest_preferences" ADD CONSTRAINT "email_digest_preferences_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_email_digest_prefs" ON "email_digest_preferences" USING btree ("user_id","organisation_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "email_bounces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid,
	"email" varchar(320) NOT NULL,
	"bounce_type" varchar(30) NOT NULL,
	"reason" text,
	"provider" varchar(20) NOT NULL,
	"raw_event" jsonb DEFAULT '{}'::jsonb,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "email_bounces" ADD CONSTRAINT "email_bounces_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_email_bounces_email" ON "email_bounces" USING btree ("email","occurred_at");
