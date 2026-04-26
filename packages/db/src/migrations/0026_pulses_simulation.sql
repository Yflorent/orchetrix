-- Add simulation flag to pulses (dry-run executions)
ALTER TABLE "pulses" ADD COLUMN IF NOT EXISTS "simulation" boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "idx_pulses_simulation" ON "pulses" ("simulation", "created_at");

-- simulation_results table for captured dry-run outputs (schema from packages/db/src/schema/pulses.ts:74)
CREATE TABLE IF NOT EXISTS "simulation_results" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pulse_id" uuid NOT NULL REFERENCES "pulses"("id") ON DELETE CASCADE,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "agent_id" uuid NOT NULL REFERENCES "agents"("id") ON DELETE CASCADE,
  "adapter_type" varchar(50) NOT NULL,
  "captured_output" jsonb DEFAULT '{}',
  "captured_calls" jsonb DEFAULT '[]',
  "context_snapshot" jsonb DEFAULT '{}',
  "estimated_tokens_in" integer NOT NULL DEFAULT 0,
  "estimated_tokens_out" integer NOT NULL DEFAULT 0,
  "estimated_cost_cents" integer NOT NULL DEFAULT 0,
  "comparison_pulse_id" uuid REFERENCES "pulses"("id") ON DELETE SET NULL,
  "diff_result" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_sim_results_pulse" ON "simulation_results" ("pulse_id");
CREATE INDEX IF NOT EXISTS "idx_sim_results_org" ON "simulation_results" ("organisation_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_sim_results_agent" ON "simulation_results" ("agent_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_sim_results_comparison" ON "simulation_results" ("comparison_pulse_id");
