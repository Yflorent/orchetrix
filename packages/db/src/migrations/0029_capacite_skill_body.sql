-- Skill-type capacites need a content body (SKILL.md markdown with frontmatter)
-- that gets materialised into a tmpdir at pulse time and mounted via
-- `claude --add-dir`. Nullable so existing non-skill capacites are unaffected.
ALTER TABLE "capacites" ADD COLUMN IF NOT EXISTS "body" text;

-- Partial index so the skills-dir builder can fetch only usable skills in one
-- query (type = 'skill' AND body is populated).
CREATE INDEX IF NOT EXISTS "idx_capacites_skill_body"
  ON "capacites" ("organisation_id")
  WHERE "type" = 'skill' AND "body" IS NOT NULL;
