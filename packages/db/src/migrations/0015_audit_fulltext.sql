-- ASM-303: Full-text search, export support, retention for audit trail.

ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_audit_search_vector"
  ON "audit_logs" USING GIN ("search_vector");--> statement-breakpoint

-- Auto-populate search_vector from action, entity_type, and metadata on insert/update.
CREATE OR REPLACE FUNCTION audit_logs_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('simple', coalesce(NEW.action, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(NEW.entity_type, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(NEW.severity, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(NEW.metadata::text, '')), 'D');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_audit_logs_search_vector ON "audit_logs";--> statement-breakpoint

CREATE TRIGGER trg_audit_logs_search_vector
  BEFORE INSERT OR UPDATE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_search_vector_update();--> statement-breakpoint

-- Backfill existing rows.
UPDATE "audit_logs" SET search_vector =
  setweight(to_tsvector('simple', coalesce(action, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(entity_type, '')), 'B') ||
  setweight(to_tsvector('simple', coalesce(severity, '')), 'C') ||
  setweight(to_tsvector('simple', coalesce(metadata::text, '')), 'D')
WHERE search_vector IS NULL;--> statement-breakpoint
