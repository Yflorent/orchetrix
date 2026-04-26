import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@orchestrix/db/schema";
import { applyMigrations } from "@orchestrix/db";

export interface TestDb {
  pg: PGlite;
  // drizzle types drift heavily across versions; consumers mock getDatabase
  // with this and destructure rows, so `any` beats a perpetual type game.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
}

/**
 * Spin up a fresh in-memory PGlite and apply every migration in
 * packages/db/src/migrations so tests see the same schema as dev/prod.
 * Call once in beforeAll, use `TRUNCATE` or targeted `DELETE` in beforeEach
 * to reset rows without the 30-40s cost of rebuilding the schema.
 */
export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite();
  await applyMigrations(pg);
  const db = drizzle({ client: pg, schema });
  return { pg, db };
}
