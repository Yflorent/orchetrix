-- Track whether a pulse was billed via a pay-per-use API key (credits) or
-- via a subscription-backed CLI (Claude Pro, ChatGPT Plus, Gemini Pro).
-- Enables cost analytics that split "paid API" vs "subscription" usage.
ALTER TABLE "pulses" ADD COLUMN IF NOT EXISTS "billing_type" varchar(20);

CREATE INDEX IF NOT EXISTS "idx_pulses_billing_type"
  ON "pulses" ("organisation_id", "billing_type", "created_at" DESC);
