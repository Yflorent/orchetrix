-- Archive support for notifications: soft-archive separate from read state.
-- Frontend notification-center relies on n.archivedAt to hide archived rows
-- without losing history.
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "archived_at" timestamptz;

CREATE INDEX IF NOT EXISTS "idx_notifications_user_active"
  ON "notifications" ("recipient_user_id", "created_at")
  WHERE "archived_at" IS NULL;
