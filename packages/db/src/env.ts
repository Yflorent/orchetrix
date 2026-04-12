function getEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing environment variable: ${key}`);
  }
  return value;
}

export function getDatabaseConfig() {
  const mode = process.env.DB_MODE ?? 'pglite';

  if (mode === 'pglite') {
    return {
      mode: 'pglite' as const,
      dataDir: process.env.PGLITE_DATA_DIR ?? './data/pglite',
    };
  }

  return {
    mode: 'postgres' as const,
    url: getEnv('DATABASE_URL'),
    poolSize: parseInt(process.env.DB_POOL_SIZE ?? '10', 10),
  };
}
