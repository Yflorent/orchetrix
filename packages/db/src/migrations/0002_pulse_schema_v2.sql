-- Rename pulse_runs → pulses
ALTER TABLE "pulse_runs" RENAME TO "pulses";--> statement-breakpoint

-- Rename columns on pulses
ALTER TABLE "pulses" RENAME COLUMN "trigger" TO "triggered_by";--> statement-breakpoint
ALTER TABLE "pulses" RENAME COLUMN "completed_at" TO "finished_at";--> statement-breakpoint

-- Add new columns to pulses
ALTER TABLE "pulses" ADD COLUMN "type" varchar(50) NOT NULL DEFAULT 'heartbeat';--> statement-breakpoint
ALTER TABLE "pulses" ADD COLUMN "config" jsonb DEFAULT '{}'::jsonb;--> statement-breakpoint

-- Drop token/cost columns (moved to pulse_metrics and agent_costs)
ALTER TABLE "pulses" DROP COLUMN IF EXISTS "tokens_input";--> statement-breakpoint
ALTER TABLE "pulses" DROP COLUMN IF EXISTS "tokens_output";--> statement-breakpoint
ALTER TABLE "pulses" DROP COLUMN IF EXISTS "cost_cents";--> statement-breakpoint
ALTER TABLE "pulses" DROP COLUMN IF EXISTS "turns";--> statement-breakpoint

-- Drop old indexes on pulse_runs
DROP INDEX IF EXISTS "idx_pulse_runs_agent";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_pulse_runs_org";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_pulse_runs_mission";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_pulse_runs_status";--> statement-breakpoint

-- Create new indexes on pulses
CREATE INDEX "idx_pulses_agent" ON "pulses" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_pulses_org" ON "pulses" USING btree ("organisation_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_pulses_mission" ON "pulses" USING btree ("mission_id");--> statement-breakpoint
CREATE INDEX "idx_pulses_status" ON "pulses" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_pulses_type" ON "pulses" USING btree ("type");--> statement-breakpoint

-- Rename pulse_run_logs → pulse_logs
ALTER TABLE "pulse_run_logs" RENAME TO "pulse_logs";--> statement-breakpoint

-- Rename column on pulse_logs
ALTER TABLE "pulse_logs" RENAME COLUMN "run_id" TO "pulse_id";--> statement-breakpoint

-- Drop old index and create new one for pulse_logs
DROP INDEX IF EXISTS "idx_pulse_logs_run";--> statement-breakpoint
CREATE INDEX "idx_pulse_logs_pulse" ON "pulse_logs" USING btree ("pulse_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_pulse_logs_level" ON "pulse_logs" USING btree ("level");--> statement-breakpoint

-- Create pulse_metrics table
CREATE TABLE "pulse_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pulse_id" uuid NOT NULL,
  "agent_id" uuid NOT NULL,
  "tokens_in" integer DEFAULT 0 NOT NULL,
  "tokens_out" integer DEFAULT 0 NOT NULL,
  "latency_ms" integer,
  "cost" numeric(12, 6) DEFAULT '0' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "pulse_metrics" ADD CONSTRAINT "pulse_metrics_pulse_id_pulses_id_fk" FOREIGN KEY ("pulse_id") REFERENCES "public"."pulses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pulse_metrics" ADD CONSTRAINT "pulse_metrics_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pulse_metrics_pulse" ON "pulse_metrics" USING btree ("pulse_id");--> statement-breakpoint
CREATE INDEX "idx_pulse_metrics_agent" ON "pulse_metrics" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_pulse_metrics_cost" ON "pulse_metrics" USING btree ("agent_id","cost");--> statement-breakpoint

-- Create agent_budgets table
CREATE TABLE "agent_budgets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "agent_id" uuid NOT NULL,
  "monthly_cents" integer DEFAULT 0 NOT NULL,
  "spent_cents" integer DEFAULT 0 NOT NULL,
  "alert_threshold" integer DEFAULT 80 NOT NULL,
  "pause_threshold" integer DEFAULT 100 NOT NULL,
  "period" varchar(7) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "agent_budgets" ADD CONSTRAINT "agent_budgets_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_agent_budgets_agent" ON "agent_budgets" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "idx_agent_budgets_period" ON "agent_budgets" USING btree ("agent_id","period");--> statement-breakpoint

-- Create agent_costs table
CREATE TABLE "agent_costs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "agent_id" uuid NOT NULL,
  "pulse_id" uuid NOT NULL,
  "model" varchar(100) NOT NULL,
  "tokens_in" integer DEFAULT 0 NOT NULL,
  "tokens_out" integer DEFAULT 0 NOT NULL,
  "cost_cents" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "agent_costs" ADD CONSTRAINT "agent_costs_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_costs" ADD CONSTRAINT "agent_costs_pulse_id_pulses_id_fk" FOREIGN KEY ("pulse_id") REFERENCES "public"."pulses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_agent_costs_agent" ON "agent_costs" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_agent_costs_pulse" ON "agent_costs" USING btree ("pulse_id");--> statement-breakpoint
CREATE INDEX "idx_agent_costs_model" ON "agent_costs" USING btree ("model","created_at");
