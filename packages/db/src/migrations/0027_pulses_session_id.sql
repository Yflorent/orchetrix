-- Persist the provider session id (Claude/Codex/Gemini CLI stream-json)
-- so subsequent pulses can resume the conversation with `--resume`.
ALTER TABLE "pulses" ADD COLUMN IF NOT EXISTS "session_id" varchar(255);

-- Lookup path: latest completed pulse for an (agent, mission) pair that has
-- a session_id — used to seed `--resume` on the next run.
CREATE INDEX IF NOT EXISTS "idx_pulses_session_lookup"
  ON "pulses" ("agent_id", "mission_id", "created_at" DESC)
  WHERE "session_id" IS NOT NULL;
