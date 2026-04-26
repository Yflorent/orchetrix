import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import postgres from 'postgres';
import { getDatabaseConfig } from './env';
import * as schema from './schema/index';

export type Database = ReturnType<typeof createDatabase>;

let _db: Database | null = null;
let _pgliteInstance: PGlite | null = null;
let _pgClient: ReturnType<typeof postgres> | null = null;

export function createDatabase() {
  const config = getDatabaseConfig();

  if (config.mode === 'pglite') {
    _pgliteInstance = new PGlite(config.dataDir);
    return drizzlePglite({ client: _pgliteInstance, schema });
  }

  _pgClient = postgres(config.url, {
    max: config.poolSize,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return drizzlePg({ client: _pgClient, schema });
}

export function getDatabase(): Database {
  if (!_db) {
    _db = createDatabase();
  }
  return _db;
}

/**
 * Returns the underlying PGlite instance when running in pglite mode. Lets
 * tests apply migrations against the same instance getDatabase() will return.
 * null when the db is postgres-backed or not yet initialized.
 */
export function getPgliteInstance(): PGlite | null {
  return _pgliteInstance;
}

export async function closeDatabase(): Promise<void> {
  if (_pgliteInstance) {
    await _pgliteInstance.close();
    _pgliteInstance = null;
  }
  if (_pgClient) {
    await _pgClient.end();
    _pgClient = null;
  }
  _db = null;
}
