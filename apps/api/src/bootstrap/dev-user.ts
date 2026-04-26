import { eq } from "drizzle-orm";
import { getDatabase, users } from "@orchestrix/db";
import { logger } from "../utils/logger.js";

const DEV_USER_ID = "00000000-0000-4000-8000-000000000001";

export async function ensureDevUser(): Promise<void> {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, DEV_USER_ID))
    .limit(1);

  if (existing) {
    return;
  }

  await db.insert(users).values({
    id: DEV_USER_ID,
    email: "dev@orchestrix.local",
    name: "Dev Admin",
    emailVerified: true,
  });
  logger.info({ devUserId: DEV_USER_ID }, "Dev user seeded");
}
