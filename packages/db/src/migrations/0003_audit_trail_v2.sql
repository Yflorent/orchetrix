DO $$ BEGIN
  CREATE TYPE "public"."actor_type" AS ENUM('agent', 'user', 'system');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "actor_type" "actor_type" DEFAULT 'system' NOT NULL;
--> statement-breakpoint
ALTER TABLE "audit_logs" RENAME COLUMN "resource_type" TO "entity_type";
--> statement-breakpoint
ALTER TABLE "audit_logs" RENAME COLUMN "resource_id" TO "entity_id";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_audit_org";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_audit_resource";
--> statement-breakpoint
CREATE INDEX "idx_audit_org_ts" ON "audit_logs" USING btree ("organisation_id","created_at");
--> statement-breakpoint
CREATE INDEX "idx_audit_entity" ON "audit_logs" USING btree ("entity_type","entity_id","created_at");
--> statement-breakpoint
CREATE INDEX "idx_audit_action" ON "audit_logs" USING btree ("action","created_at");
