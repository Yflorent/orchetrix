import { z } from "zod";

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
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | null = null;

export function getEnv(): Env {
  if (!_env) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const formatted = result.error.flatten().fieldErrors;
      throw new Error(
        `Invalid environment variables:\n${JSON.stringify(formatted, null, 2)}`,
      );
    }
    _env = result.data;
  }
  return _env;
}
