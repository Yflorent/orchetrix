-- Workflow runs track each invocation of a workflow_template. Unlike the
-- template (the recipe), a run captures the live state: frozen graph snapshot,
-- per-node status/output, current node, and terminal status/error.
CREATE TABLE IF NOT EXISTS "workflow_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organisation_id" uuid NOT NULL REFERENCES "organisations"("id") ON DELETE CASCADE,
  "template_id" uuid NOT NULL REFERENCES "workflow_templates"("id") ON DELETE CASCADE,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "trigger_kind" varchar(20) NOT NULL DEFAULT 'manual',
  "graph_snapshot" jsonb NOT NULL,
  "node_results" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "current_node_id" varchar(100),
  "error_message" text,
  "input" jsonb DEFAULT '{}'::jsonb,
  "output" jsonb,
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_workflow_runs_template"
  ON "workflow_runs" ("template_id", "created_at");

CREATE INDEX IF NOT EXISTS "idx_workflow_runs_org_status"
  ON "workflow_runs" ("organisation_id", "status", "created_at");
