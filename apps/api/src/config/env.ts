import { z } from "zod";

const DEV_DEFAULTS: Record<string, string> = {
  JWT_SECRET: "orchestrix-dev-secret-change-in-production",
  VAULT_ROOT_KEY: "orchestrix-vault-root-dev-secret-change-in-production!!",
  EMAIL_UNSUBSCRIBE_SECRET: "orchestrix-unsubscribe-dev-secret-change-in-production",
  INTEGRATIONS_STATE_SECRET: "orchestrix-integrations-state-secret-change-in-production",
};

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  HOST: z.string().default("0.0.0.0"),

  DATABASE_URL: z.string().url().optional(),
  DATABASE_MODE: z.enum(["pglite", "postgres"]).default("pglite"),
  DATABASE_DATA_DIR: z.string().default("./data/pglite"),

  JWT_SECRET: z.string().min(32).default("orchestrix-dev-secret-change-in-production"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().default(100),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),

  EMAIL_PROVIDER: z.enum(["console", "smtp", "sendgrid"]).default("console"),
  EMAIL_FROM: z.string().default("Orchestrix <no-reply@orchestrix.local>"),
  EMAIL_REPLY_TO: z.string().optional(),
  EMAIL_APP_URL: z.string().default("http://localhost:3000"),
  EMAIL_UNSUBSCRIBE_SECRET: z
    .string()
    .min(32)
    .default("orchestrix-unsubscribe-dev-secret-change-in-production"),
  EMAIL_DIGEST_CRON_MS: z.coerce.number().int().positive().default(600_000),
  EMAIL_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),

  SENDGRID_API_KEY: z.string().optional(),
  SENDGRID_WEBHOOK_PUBLIC_KEY: z.string().optional(),

  APP_BASE_URL: z.string().default("http://localhost:3001"),
  INTEGRATIONS_STATE_SECRET: z
    .string()
    .min(32)
    .default("orchestrix-integrations-state-secret-change-in-production"),

  SLACK_CLIENT_ID: z.string().optional(),
  SLACK_CLIENT_SECRET: z.string().optional(),
  SLACK_SIGNING_SECRET: z.string().optional(),
  SLACK_SCOPES: z
    .string()
    .default("chat:write,commands,incoming-webhook,channels:read,users:read"),

  DISCORD_CLIENT_ID: z.string().optional(),
  DISCORD_CLIENT_SECRET: z.string().optional(),
  DISCORD_PUBLIC_KEY: z.string().optional(),
  DISCORD_BOT_TOKEN: z.string().optional(),
  DISCORD_SCOPES: z.string().default("bot applications.commands webhook.incoming"),

  ALLOW_DEV_AUTH: z
    .enum(["true", "false"])
    .default(process.env.NODE_ENV === "production" ? "false" : "true")
    .transform((v) => v === "true"),

  VAULT_ROOT_KEY: z
    .string()
    .min(32)
    .default("orchestrix-vault-root-dev-secret-change-in-production!!"),

  EMBEDDING_PROVIDER: z.enum(["mock", "openai"]).default("mock"),
  EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  KNOWLEDGE_CHUNK_SIZE: z.coerce.number().int().positive().default(800),
  KNOWLEDGE_CHUNK_OVERLAP: z.coerce.number().int().min(0).default(200),

  SEARCH_SEMANTIC_WEIGHT: z.coerce.number().min(0).max(1).default(0.7),
  SEARCH_SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.3),
  SEARCH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),

  CONTEXT_INJECTION_ENABLED: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  CONTEXT_INJECTION_MAX_TOKENS: z.coerce.number().int().positive().default(4000),
  CONTEXT_INJECTION_MAX_CHUNKS: z.coerce.number().int().positive().default(10),
  CONTEXT_INJECTION_SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.25),
  CONTEXT_INJECTION_CACHE_TTL_SEC: z.coerce.number().int().min(0).default(300),

  // Default on outside tests so /metrics responds in dev (K8s probes wire to it
   // in the Helm chart) and so the Prometheus exporter is live without extra
   // setup. Tests explicitly set NODE_ENV=test to avoid opening port 9464.
  OTEL_ENABLED: z
    .enum(["true", "false"])
    .default(process.env.NODE_ENV === "test" ? "false" : "true")
    .transform((v) => v === "true"),
  OTEL_SERVICE_NAME: z.string().default("orchestrix-api"),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_METRICS_PORT: z.coerce.number().int().positive().default(9464),

  REDIS_URL: z.string().optional(),

  SENTRY_DSN: z.string().optional(),
  SENTRY_ENVIRONMENT: z.string().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),
}).superRefine((data, ctx) => {
  const isProd = data.NODE_ENV === "production";
  for (const [key, devDefault] of Object.entries(DEV_DEFAULTS)) {
    const value = data[key as keyof typeof data] as string;
    if (value === devDefault) {
      if (isProd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} must not use the default dev value in production. Generate a secure value: openssl rand -hex 32`,
        });
      } else if (typeof console !== "undefined") {
        console.warn(
          `[env] WARNING: ${key} is using an insecure default. Set a real secret before deploying to production.`,
        );
      }
    }
  }

  // Defense-in-depth: the default for ALLOW_DEV_AUTH already flips to false when
  // NODE_ENV=production, but an operator can still force it back to true via a
  // prod .env. Hard-reject so the API refuses to boot instead of quietly
  // accepting a public auth bypass.
  if (isProd && data.ALLOW_DEV_AUTH === true) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["ALLOW_DEV_AUTH"],
      message:
        "ALLOW_DEV_AUTH=true is forbidden when NODE_ENV=production. The dev auth bypass grants anonymous admin access and must never be enabled in prod.",
    });
  }
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | null = null;

export function getEnv(): Env {
  if (!_env) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const formatted = result.error.flatten().fieldErrors;
      const msg = `Invalid environment variables:\n${JSON.stringify(formatted, null, 2)}`;
      console.error(msg);
      if (process.env.NODE_ENV === "production") {
        process.exit(1);
      }
      throw new Error(msg);
    }
    _env = result.data;
  }
  return _env;
}
