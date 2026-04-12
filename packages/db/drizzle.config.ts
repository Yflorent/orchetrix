import { defineConfig } from 'drizzle-kit';

const isPglite = (process.env.DB_MODE ?? 'pglite') === 'pglite';

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './src/migrations',
  dialect: 'postgresql',
  dbCredentials: isPglite
    ? { url: 'postgresql://localhost:5432/orchestrix' }
    : { url: process.env.DATABASE_URL! },
});
