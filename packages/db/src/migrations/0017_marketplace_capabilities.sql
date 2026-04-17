ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "category" varchar(100);
--> statement-breakpoint
ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "icon" varchar(10);
--> statement-breakpoint
ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "is_public" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "deprecated" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "created_by_agent_id" uuid;
--> statement-breakpoint
ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "created_by_user_id" uuid;
--> statement-breakpoint
ALTER TABLE "agent_capacites" ADD COLUMN IF NOT EXISTS "version_id" uuid;
--> statement-breakpoint
ALTER TABLE "agent_capacites" ADD COLUMN IF NOT EXISTS "pin_version" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "capacite_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"capacite_id" uuid NOT NULL,
	"version" varchar(50) NOT NULL,
	"major" integer NOT NULL,
	"minor" integer NOT NULL,
	"patch" integer NOT NULL,
	"prerelease" varchar(100),
	"changelog" text,
	"config_schema" jsonb,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"source_url" text,
	"checksum" varchar(128),
	"status" varchar(30) DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketplace_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"capacite_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"title" varchar(500) NOT NULL,
	"short_description" varchar(300),
	"long_description" text,
	"category" varchar(100) NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb,
	"icon" varchar(10),
	"banner_url" text,
	"screenshot_urls" jsonb DEFAULT '[]'::jsonb,
	"pricing_model" varchar(30) DEFAULT 'free' NOT NULL,
	"price_cents" integer DEFAULT 0,
	"currency" varchar(3) DEFAULT 'EUR',
	"status" varchar(30) DEFAULT 'draft' NOT NULL,
	"featured_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by_user_id" uuid,
	"install_count" integer DEFAULT 0 NOT NULL,
	"avg_rating" integer,
	"rating_count" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketplace_ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"user_id" uuid,
	"agent_id" uuid,
	"rating" integer NOT NULL,
	"title" varchar(255),
	"review" text,
	"helpful" integer DEFAULT 0 NOT NULL,
	"status" varchar(30) DEFAULT 'published' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_rating_range" CHECK ("marketplace_ratings"."rating" >= 1 AND "marketplace_ratings"."rating" <= 5)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "marketplace_installations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"capacite_id" uuid NOT NULL,
	"organisation_id" uuid NOT NULL,
	"version_id" uuid,
	"installed_by_user_id" uuid,
	"installed_by_agent_id" uuid,
	"status" varchar(30) DEFAULT 'active' NOT NULL,
	"auto_update" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb,
	"installed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"uninstalled_at" timestamp with time zone
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "capacites" ADD CONSTRAINT "capacites_created_by_agent_id_agents_id_fk" FOREIGN KEY ("created_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "capacites" ADD CONSTRAINT "capacites_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "agent_capacites" ADD CONSTRAINT "agent_capacites_version_id_capacite_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."capacite_versions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "capacite_versions" ADD CONSTRAINT "capacite_versions_capacite_id_capacites_id_fk" FOREIGN KEY ("capacite_id") REFERENCES "public"."capacites"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_listings" ADD CONSTRAINT "marketplace_listings_capacite_id_capacites_id_fk" FOREIGN KEY ("capacite_id") REFERENCES "public"."capacites"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_listings" ADD CONSTRAINT "marketplace_listings_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_listings" ADD CONSTRAINT "marketplace_listings_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_ratings" ADD CONSTRAINT "marketplace_ratings_listing_id_marketplace_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."marketplace_listings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_ratings" ADD CONSTRAINT "marketplace_ratings_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_ratings" ADD CONSTRAINT "marketplace_ratings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_ratings" ADD CONSTRAINT "marketplace_ratings_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_installations" ADD CONSTRAINT "marketplace_installations_listing_id_marketplace_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."marketplace_listings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_installations" ADD CONSTRAINT "marketplace_installations_capacite_id_capacites_id_fk" FOREIGN KEY ("capacite_id") REFERENCES "public"."capacites"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_installations" ADD CONSTRAINT "marketplace_installations_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_installations" ADD CONSTRAINT "marketplace_installations_version_id_capacite_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."capacite_versions"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_installations" ADD CONSTRAINT "marketplace_installations_installed_by_user_id_users_id_fk" FOREIGN KEY ("installed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "marketplace_installations" ADD CONSTRAINT "marketplace_installations_installed_by_agent_id_agents_id_fk" FOREIGN KEY ("installed_by_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacites_org" ON "capacites" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacites_type" ON "capacites" USING btree ("organisation_id","type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacites_category" ON "capacites" USING btree ("organisation_id","category");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacites_public" ON "capacites" USING btree ("is_public");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_capacite_versions_cap_ver" ON "capacite_versions" USING btree ("capacite_id","version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacite_versions_cap" ON "capacite_versions" USING btree ("capacite_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacite_versions_semver" ON "capacite_versions" USING btree ("capacite_id","major","minor","patch");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_capacite_versions_status" ON "capacite_versions" USING btree ("capacite_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_marketplace_capacite" ON "marketplace_listings" USING btree ("capacite_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_org" ON "marketplace_listings" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_category" ON "marketplace_listings" USING btree ("category");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_status" ON "marketplace_listings" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_featured" ON "marketplace_listings" USING btree ("featured_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_rating" ON "marketplace_listings" USING btree ("avg_rating");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_installs" ON "marketplace_listings" USING btree ("install_count");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_marketplace_ratings_listing_org" ON "marketplace_ratings" USING btree ("listing_id","organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_ratings_listing" ON "marketplace_ratings" USING btree ("listing_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_ratings_org" ON "marketplace_ratings" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_ratings_rating" ON "marketplace_ratings" USING btree ("listing_id","rating");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_marketplace_install_listing_org" ON "marketplace_installations" USING btree ("listing_id","organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_install_org" ON "marketplace_installations" USING btree ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_install_cap" ON "marketplace_installations" USING btree ("capacite_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_marketplace_install_status" ON "marketplace_installations" USING btree ("organisation_id","status");
