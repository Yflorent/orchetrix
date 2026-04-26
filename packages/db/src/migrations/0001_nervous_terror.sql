ALTER TABLE "missions" ADD COLUMN "search_vector" "tsvector";--> statement-breakpoint
ALTER TABLE "mission_comments" ADD CONSTRAINT "mission_comments_parent_id_mission_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."mission_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missions" ADD CONSTRAINT "missions_parent_id_missions_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."missions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_missions_search" ON "missions" USING gin ("search_vector");--> statement-breakpoint
CREATE OR REPLACE FUNCTION missions_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector := setweight(to_tsvector('french', coalesce(NEW.title, '')), 'A') ||
                       setweight(to_tsvector('french', coalesce(NEW.description, '')), 'B');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER trg_missions_search_vector
  BEFORE INSERT OR UPDATE OF title, description ON missions
  FOR EACH ROW
  EXECUTE FUNCTION missions_search_vector_update();--> statement-breakpoint
UPDATE missions SET search_vector =
  setweight(to_tsvector('french', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('french', coalesce(description, '')), 'B')
WHERE search_vector IS NULL;