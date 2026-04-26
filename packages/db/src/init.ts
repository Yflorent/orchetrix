import { readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { getDatabaseConfig } from './env';

const __dirname = dirname(fileURLToPath(import.meta.url));

// PGlite lacks pgvector. The production migrations reference vector columns
// and HNSW/IVFFlat indexes — rewrite them to text + no-op indexes so the
// same .sql files load without modification in dev and tests.
function patchVectorTypes(sql: string): string {
  return sql
    .replace(/CREATE EXTENSION[^;]*vector[^;]*;/gi, '-- skipped pgvector')
    .replace(/\bvector\(\d+\)/gi, 'text')
    .replace(/.*hnsw.*vector_cosine_ops.*/gi, '-- skipped vector index')
    .replace(/.*USING\s+ivfflat.*/gi, '-- skipped vector index');
}

export interface ApplyMigrationsOptions {
  /** When true, logs `  ✓ file` / `  ⊘ file (already exists)` per migration. */
  verbose?: boolean;
}

/**
 * Apply every SQL migration in packages/db/src/migrations to an existing PGlite
 * instance. Swallows "already exists" errors (42P07 / 42710) so it can be
 * re-run against a populated DB; other errors are logged but not thrown.
 */
export async function applyMigrations(
  pg: PGlite,
  { verbose = false }: ApplyMigrationsOptions = {},
): Promise<void> {
  const migrationsDir = join(__dirname, 'migrations');
  const files = (await readdir(migrationsDir))
    .filter((f: string) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    let content = await readFile(join(migrationsDir, file), 'utf-8');
    content = patchVectorTypes(content);
    const sql = content.replace(/--> statement-breakpoint/g, '');

    try {
      await pg.exec(sql);
      if (verbose) console.log(`  ✓ ${file}`);
    } catch (e: any) {
      if (e.code === '42P07' || e.code === '42710') {
        if (verbose) console.log(`  ⊘ ${file} (already exists)`);
      } else {
        console.error(`  ✗ ${file}: ${e.message || e}`);
      }
    }
  }
}

async function main() {
  const config = getDatabaseConfig();
  if (config.mode !== 'pglite') {
    console.error('Init script only supports PGlite mode');
    process.exit(1);
  }

  const pg = new PGlite(config.dataDir);
  console.log(`Applying migrations to ${config.dataDir}...`);
  await applyMigrations(pg, { verbose: true });
  console.log('Schema init complete.');
  await pg.close();
}

// Only run when invoked directly as a CLI (pnpm db:init), not when imported.
const invokedAsScript =
  import.meta.url === `file://${process.argv[1]}` ||
  import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') ?? '');

if (invokedAsScript) {
  main().catch((e) => {
    console.error('Init failed:', e);
    process.exit(1);
  });
}
