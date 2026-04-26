-- Organisation-level budget tracking
CREATE TABLE IF NOT EXISTS organisation_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  period VARCHAR(7) NOT NULL,
  monthly_cents INTEGER NOT NULL DEFAULT 0,
  spent_cents INTEGER NOT NULL DEFAULT 0,
  alert_threshold INTEGER NOT NULL DEFAULT 80,
  pause_threshold INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organisation_id, period)
);
CREATE INDEX IF NOT EXISTS idx_org_budgets_org ON organisation_budgets(organisation_id);

-- Downgrade tracking on pulse_metrics
ALTER TABLE pulse_metrics ADD COLUMN IF NOT EXISTS downgraded_from VARCHAR(100);
