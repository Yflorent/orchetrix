-- ASM-300: Multi-level approvals engine (workflows, steps, decisions, delegations)

-- Governance base tables (idempotent guards for ASM-299 parallel work)

CREATE TABLE IF NOT EXISTS "permissions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "key" varchar(100) NOT NULL UNIQUE,
    "resource" varchar(50) NOT NULL,
    "action" varchar(50) NOT NULL,
    "description" text,
    "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_permissions_resource" ON "permissions" ("resource");
--> statement-breakpoint

ALTER TABLE "custom_roles" ADD COLUMN IF NOT EXISTS "description" text;
--> statement-breakpoint
ALTER TABLE "custom_roles" ADD COLUMN IF NOT EXISTS "is_system" boolean NOT NULL DEFAULT false;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "role_permissions" (
    "role_id" uuid NOT NULL,
    "permission_id" uuid NOT NULL,
    "granted_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_fkey"
        FOREIGN KEY ("role_id") REFERENCES "custom_roles"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_fkey"
        FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_role_permission" ON "role_permissions" ("role_id", "permission_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_role_permissions_role" ON "role_permissions" ("role_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "agent_roles" (
    "agent_id" uuid NOT NULL,
    "role_id" uuid NOT NULL,
    "assigned_by_user_id" uuid,
    "assigned_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "agent_roles" ADD CONSTRAINT "agent_roles_agent_fkey"
        FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "agent_roles" ADD CONSTRAINT "agent_roles_role_fkey"
        FOREIGN KEY ("role_id") REFERENCES "custom_roles"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "agent_roles" ADD CONSTRAINT "agent_roles_assigner_fkey"
        FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_agent_role" ON "agent_roles" ("agent_id", "role_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_agent_roles_agent" ON "agent_roles" ("agent_id");
--> statement-breakpoint

-- Approval policies (workflow templates)

CREATE TABLE IF NOT EXISTS "approval_policies" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "organisation_id" uuid NOT NULL,
    "type" varchar(100) NOT NULL,
    "name" varchar(255) NOT NULL,
    "description" text,
    "steps" jsonb NOT NULL DEFAULT '[]'::jsonb,
    "sla_hours" integer,
    "enabled" boolean NOT NULL DEFAULT true,
    "created_at" timestamp with time zone NOT NULL DEFAULT now(),
    "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_policies" ADD CONSTRAINT "approval_policies_org_fkey"
        FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_approval_policies_org_type" ON "approval_policies" ("organisation_id", "type");
--> statement-breakpoint

-- Extend approvals table (add policy_id, current_step, total_steps if missing)

ALTER TABLE "approvals" ADD COLUMN IF NOT EXISTS "policy_id" uuid;
--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN IF NOT EXISTS "current_step" integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN IF NOT EXISTS "total_steps" integer NOT NULL DEFAULT 1;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approvals" ADD CONSTRAINT "approvals_policy_fkey"
        FOREIGN KEY ("policy_id") REFERENCES "approval_policies"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approvals_policy" ON "approvals" ("policy_id");
--> statement-breakpoint

-- Approval steps (per-request per-step state)

CREATE TABLE IF NOT EXISTS "approval_steps" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "approval_id" uuid NOT NULL,
    "step_order" integer NOT NULL,
    "name" varchar(200),
    "strategy" varchar(20) NOT NULL DEFAULT 'any',
    "required_count" integer NOT NULL DEFAULT 1,
    "approvals_received" integer NOT NULL DEFAULT 0,
    "rejections_received" integer NOT NULL DEFAULT 0,
    "eligible_approver_user_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
    "required_role_id" uuid,
    "required_role_name" varchar(100),
    "assigned_user_id" uuid,
    "assigned_agent_id" uuid,
    "status" varchar(20) NOT NULL DEFAULT 'pending',
    "decision" varchar(20),
    "decision_reason" text,
    "decided_by_user_id" uuid,
    "decided_by_agent_id" uuid,
    "decided_at" timestamp with time zone,
    "deadline_at" timestamp with time zone,
    "on_timeout_action" varchar(20) NOT NULL DEFAULT 'escalate',
    "escalation_to_user_id" uuid,
    "escalation_to_role" varchar(50),
    "escalated_from_user_id" uuid,
    "started_at" timestamp with time zone,
    "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "name" varchar(200);
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "strategy" varchar(20) NOT NULL DEFAULT 'any';
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "required_count" integer NOT NULL DEFAULT 1;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "approvals_received" integer NOT NULL DEFAULT 0;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "rejections_received" integer NOT NULL DEFAULT 0;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "eligible_approver_user_ids" jsonb NOT NULL DEFAULT '[]'::jsonb;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "status" varchar(20) NOT NULL DEFAULT 'pending';
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "deadline_at" timestamp with time zone;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "on_timeout_action" varchar(20) NOT NULL DEFAULT 'escalate';
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "escalation_to_user_id" uuid;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "escalation_to_role" varchar(50);
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "escalated_from_user_id" uuid;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD COLUMN IF NOT EXISTS "started_at" timestamp with time zone;
EXCEPTION WHEN others THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_approval_fkey"
        FOREIGN KEY ("approval_id") REFERENCES "approvals"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_required_role_fkey"
        FOREIGN KEY ("required_role_id") REFERENCES "custom_roles"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_assigned_user_fkey"
        FOREIGN KEY ("assigned_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_assigned_agent_fkey"
        FOREIGN KEY ("assigned_agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_decided_by_user_fkey"
        FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_decided_by_agent_fkey"
        FOREIGN KEY ("decided_by_agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_escalation_user_fkey"
        FOREIGN KEY ("escalation_to_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_escalated_from_fkey"
        FOREIGN KEY ("escalated_from_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_approval_step_order" ON "approval_steps" ("approval_id", "step_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_steps_approval" ON "approval_steps" ("approval_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_steps_assignee_user" ON "approval_steps" ("assigned_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_steps_status_deadline" ON "approval_steps" ("status", "deadline_at");
--> statement-breakpoint

-- Approval decisions (audit of individual votes)

CREATE TABLE IF NOT EXISTS "approval_decisions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "approval_id" uuid NOT NULL,
    "step_id" uuid NOT NULL,
    "approver_user_id" uuid,
    "approver_agent_id" uuid,
    "decision" varchar(20) NOT NULL,
    "reason" text,
    "delegated_from_user_id" uuid,
    "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_approval_fkey"
        FOREIGN KEY ("approval_id") REFERENCES "approvals"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_step_fkey"
        FOREIGN KEY ("step_id") REFERENCES "approval_steps"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_approver_user_fkey"
        FOREIGN KEY ("approver_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_approver_agent_fkey"
        FOREIGN KEY ("approver_agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_delegated_from_fkey"
        FOREIGN KEY ("delegated_from_user_id") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_decisions_approval" ON "approval_decisions" ("approval_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_decisions_step" ON "approval_decisions" ("step_id");
--> statement-breakpoint

-- Approval delegations (temporary handoff from user X to user Y)

CREATE TABLE IF NOT EXISTS "approval_delegations" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "organisation_id" uuid NOT NULL,
    "from_user_id" uuid NOT NULL,
    "to_user_id" uuid NOT NULL,
    "scope_resource_type" varchar(100),
    "reason" text,
    "start_at" timestamp with time zone NOT NULL DEFAULT now(),
    "end_at" timestamp with time zone NOT NULL,
    "revoked_at" timestamp with time zone,
    "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_delegations" ADD CONSTRAINT "approval_delegations_org_fkey"
        FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_delegations" ADD CONSTRAINT "approval_delegations_from_fkey"
        FOREIGN KEY ("from_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "approval_delegations" ADD CONSTRAINT "approval_delegations_to_fkey"
        FOREIGN KEY ("to_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_delegations_from" ON "approval_delegations" ("organisation_id", "from_user_id", "end_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approval_delegations_to" ON "approval_delegations" ("organisation_id", "to_user_id", "end_at");
