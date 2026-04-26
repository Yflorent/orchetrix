CREATE TABLE IF NOT EXISTS "replay_scenarios" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "name" varchar(255) NOT NULL,
  "description" varchar(1000),
  "source_pulse_ids" jsonb NOT NULL DEFAULT '[]',
  "param_overrides" jsonb NOT NULL DEFAULT '{}',
  "filter_criteria" jsonb NOT NULL DEFAULT '{}',
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "created_by_user_id" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "replay_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scenario_id" uuid NOT NULL REFERENCES "replay_scenarios"("id") ON DELETE CASCADE,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "replayed_pulse_count" integer NOT NULL DEFAULT 0,
  "total_pulse_count" integer NOT NULL DEFAULT 0,
  "param_overrides" jsonb NOT NULL DEFAULT '{}',
  "diff_summary" jsonb,
  "diff_details" jsonb,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "error_message" varchar(2000),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "replay_pulse_results" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "run_id" uuid NOT NULL REFERENCES "replay_runs"("id") ON DELETE CASCADE,
  "original_pulse_id" uuid NOT NULL REFERENCES "pulses"("id") ON DELETE CASCADE,
  "replayed_pulse_id" uuid REFERENCES "pulses"("id") ON DELETE SET NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "original_output" jsonb,
  "replayed_output" jsonb,
  "diff" jsonb,
  "match_score" integer,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_replay_scenarios_org" ON "replay_scenarios" ("organisation_id");
CREATE INDEX IF NOT EXISTS "idx_replay_scenarios_status" ON "replay_scenarios" ("status");
CREATE INDEX IF NOT EXISTS "idx_replay_runs_scenario" ON "replay_runs" ("scenario_id");
CREATE INDEX IF NOT EXISTS "idx_replay_runs_org" ON "replay_runs" ("organisation_id");
CREATE INDEX IF NOT EXISTS "idx_replay_runs_status" ON "replay_runs" ("status");
CREATE INDEX IF NOT EXISTS "idx_replay_pulse_results_run" ON "replay_pulse_results" ("run_id");
CREATE INDEX IF NOT EXISTS "idx_replay_pulse_results_original" ON "replay_pulse_results" ("original_pulse_id");
