-- ASM-301: RBAC granulaire (departments, user_roles, mappings)

CREATE TABLE IF NOT EXISTS "user_roles" (
    "user_id" uuid NOT NULL,
    "organisation_id" uuid NOT NULL,
    "role_id" uuid NOT NULL,
    "assigned_by_user_id" uuid,
    "assigned_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_org_fkey"
        FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_fkey"
        FOREIGN KEY ("role_id") REFERENCES "custom_roles"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_fkey"
        FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_role" ON "user_roles" ("user_id", "organisation_id", "role_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_roles_user" ON "user_roles" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_roles_org" ON "user_roles" ("organisation_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "departments" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "organisation_id" uuid NOT NULL,
    "name" varchar(100) NOT NULL,
    "slug" varchar(100) NOT NULL,
    "description" text,
    "parent_id" uuid,
    "manager_agent_id" uuid,
    "default_role_id" uuid,
    "created_at" timestamp with time zone NOT NULL DEFAULT now(),
    "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "departments" ADD CONSTRAINT "departments_org_fkey"
        FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "departments" ADD CONSTRAINT "departments_parent_fkey"
        FOREIGN KEY ("parent_id") REFERENCES "departments"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "departments" ADD CONSTRAINT "departments_manager_agent_fkey"
        FOREIGN KEY ("manager_agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "departments" ADD CONSTRAINT "departments_default_role_fkey"
        FOREIGN KEY ("default_role_id") REFERENCES "custom_roles"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_departments_org_slug" ON "departments" ("organisation_id", "slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_departments_org" ON "departments" ("organisation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_departments_parent" ON "departments" ("parent_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "department_roles" (
    "department_id" uuid NOT NULL,
    "role_id" uuid NOT NULL,
    "assigned_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "department_roles" ADD CONSTRAINT "department_roles_dept_fkey"
        FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "department_roles" ADD CONSTRAINT "department_roles_role_fkey"
        FOREIGN KEY ("role_id") REFERENCES "custom_roles"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_department_role" ON "department_roles" ("department_id", "role_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_department_roles_dept" ON "department_roles" ("department_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "agent_departments" (
    "agent_id" uuid NOT NULL,
    "department_id" uuid NOT NULL,
    "is_primary" boolean NOT NULL DEFAULT false,
    "assigned_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "agent_departments" ADD CONSTRAINT "agent_departments_agent_fkey"
        FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "agent_departments" ADD CONSTRAINT "agent_departments_dept_fkey"
        FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_agent_department" ON "agent_departments" ("agent_id", "department_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_agent_departments_agent" ON "agent_departments" ("agent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_agent_departments_dept" ON "agent_departments" ("department_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "user_departments" (
    "user_id" uuid NOT NULL,
    "department_id" uuid NOT NULL,
    "is_primary" boolean NOT NULL DEFAULT false,
    "assigned_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "user_departments" ADD CONSTRAINT "user_departments_user_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "user_departments" ADD CONSTRAINT "user_departments_dept_fkey"
        FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_department" ON "user_departments" ("user_id", "department_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_departments_user" ON "user_departments" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_user_departments_dept" ON "user_departments" ("department_id");
