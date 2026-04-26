import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDatabase, organisations } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { requirePermission } from "../../middleware/permission.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  deleteSecret,
  listSecrets,
  putSecret,
  getSecret,
} from "../../services/vault.js";
import { resolveDefaultOrgId } from "../../middleware/tenant.js";

const router = Router();

router.param("orgId", resolveDefaultOrgId);

const SCOPE = "api-keys";

const orgParams = z.object({ orgId: z.string().uuid() });
const providerParams = z.object({
  orgId: z.string().uuid(),
  provider: z.string().min(1).max(64),
});

// `anthropic-oauth` is the vault slug used for OAuth tokens issued by Claude
// (e.g. `sk-ant-oat01-…`). It lives alongside the regular `anthropic` API key
// so an org can store both credentials and pick one per agent.
const providers = ["anthropic", "anthropic-oauth", "openai", "google", "custom"] as const;
type Provider = (typeof providers)[number];

const credentialTypes = ["api_key", "oauth"] as const;
type CredentialType = (typeof credentialTypes)[number];

const putBody = z.object({
  apiKey: z.string().min(1),
  provider: z.enum(providers),
  label: z.string().max(128).optional(),
  baseUrl: z.string().url().optional(),
  credentialType: z.enum(credentialTypes).optional(),
});

const testBody = z.object({
  provider: z.enum(providers),
  apiKey: z.string().min(1),
  baseUrl: z.string().url().optional(),
  credentialType: z.enum(credentialTypes).optional(),
});

function resolveCredentialType(
  provider: Provider,
  explicit: CredentialType | undefined,
  apiKey: string,
): CredentialType {
  if (explicit) return explicit;
  if (provider === "anthropic-oauth") return "oauth";
  if (provider === "anthropic" && apiKey.startsWith("sk-ant-oat")) return "oauth";
  return "api_key";
}

function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return key.slice(0, 4) + "••••" + key.slice(-4);
}

async function testProviderConnection(
  provider: Provider,
  apiKey: string,
  baseUrl: string | undefined,
  credentialType: CredentialType,
): Promise<{ success: boolean; message: string }> {
  try {
    let url: string;
    const headers: Record<string, string> = {};
    const isAnthropic = provider === "anthropic" || provider === "anthropic-oauth";

    switch (provider) {
      case "anthropic":
      case "anthropic-oauth":
        url = "https://api.anthropic.com/v1/messages";
        headers["anthropic-version"] = "2023-06-01";
        headers["content-type"] = "application/json";
        if (credentialType === "oauth") {
          headers["Authorization"] = `Bearer ${apiKey}`;
          headers["anthropic-beta"] = "oauth-2025-04-20";
        } else {
          headers["x-api-key"] = apiKey;
        }
        break;
      case "openai":
        url = "https://api.openai.com/v1/models";
        headers["Authorization"] = `Bearer ${apiKey}`;
        break;
      case "google":
        url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
        break;
      case "custom":
        if (!baseUrl) return { success: false, message: "Base URL required for custom provider" };
        url = baseUrl;
        headers["Authorization"] = `Bearer ${apiKey}`;
        break;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    const res = await fetch(url!, {
      method: isAnthropic ? "POST" : "GET",
      headers,
      signal: controller.signal,
      ...(isAnthropic
        ? {
            body: JSON.stringify({
              model: "claude-sonnet-4-20250514",
              max_tokens: 1,
              messages: [{ role: "user", content: "test" }],
            }),
          }
        : {}),
    });

    clearTimeout(timeout);

    if (res.ok || (isAnthropic && res.status < 500 && res.status !== 401 && res.status !== 403)) {
      return { success: true, message: "Connection successful" };
    }

    if (res.status === 401 || res.status === 403) {
      return { success: false, message: "Invalid API key" };
    }

    return { success: false, message: `Provider returned status ${res.status}` };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return { success: false, message };
  }
}

router.get(
  "/organisations/:orgId/settings/api-keys",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  requirePermission("vault", "read"),
  async (req: Request, res: Response) => {
    const rows = await listSecrets(req.organisationId!, SCOPE);
    const items = rows.map((r) => {
      const meta = (r.metadata as Record<string, unknown>) ?? {};
      const credentialType =
        (meta.credentialType as CredentialType | undefined) ??
        (r.name === "anthropic-oauth" ? "oauth" : "api_key");
      return {
        id: r.id,
        provider: r.name,
        label: meta.label ?? r.name,
        baseUrl: meta.baseUrl ?? null,
        maskedKey: meta.maskedKey ?? "••••••••",
        credentialType,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    });
    res.json({ items });
  },
);

router.put(
  "/organisations/:orgId/settings/api-keys/:provider",
  authenticate,
  tenantContext,
  validate({ params: providerParams, body: putBody }),
  requirePermission("vault", "write"),
  auditWrite("api_key", "upsert"),
  async (req: Request, res: Response) => {
    const { provider } = req.params as z.infer<typeof providerParams>;
    const body = req.body as z.infer<typeof putBody>;
    const credentialType = resolveCredentialType(
      body.provider,
      body.credentialType,
      body.apiKey,
    );

    // Normalize storage slug: OAuth tokens always live under `anthropic-oauth`
    // so both credentials can coexist for the same org.
    const storageName =
      body.provider === "anthropic" && credentialType === "oauth"
        ? "anthropic-oauth"
        : provider;

    const id = await putSecret({
      organisationId: req.organisationId!,
      scope: SCOPE,
      name: storageName,
      value: body.apiKey,
      metadata: {
        provider: body.provider === "anthropic-oauth" ? "anthropic" : body.provider,
        credentialType,
        label: body.label ?? storageName,
        baseUrl: body.baseUrl ?? null,
        maskedKey: maskKey(body.apiKey),
      },
    });

    res.status(201).json({ id, provider: storageName, credentialType });
  },
);

router.delete(
  "/organisations/:orgId/settings/api-keys/:provider",
  authenticate,
  tenantContext,
  validate({ params: providerParams }),
  requirePermission("vault", "write"),
  auditWrite("api_key"),
  async (req: Request, res: Response) => {
    const { provider } = req.params as z.infer<typeof providerParams>;
    await deleteSecret(req.organisationId!, SCOPE, provider);
    res.status(204).end();
  },
);

router.post(
  "/organisations/:orgId/settings/api-keys/test",
  authenticate,
  tenantContext,
  validate({ params: orgParams, body: testBody }),
  requirePermission("vault", "read"),
  auditWrite("api_key", "test"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof testBody>;
    const credentialType = resolveCredentialType(body.provider, body.credentialType, body.apiKey);
    const result = await testProviderConnection(body.provider, body.apiKey, body.baseUrl, credentialType);
    res.json(result);
  },
);

// ── Preferred LLM settings (org-level) ──────────────────────────────────────
// Persisted in organisations.settings.llm. Reads never expose API keys (those
// live encrypted in the vault, accessed via getSecret).

const llmProviderEnum = z.enum(["anthropic", "openai", "google"]);

// Model IDs for Claude/GPT/Gemini always contain a hyphen and are ≥5 chars.
// Short garbage like "k" bubbled up to the provider as a 404, so reject it at
// the boundary. Empty/null means "use the adapter default".
const putLlmBody = z.object({
  preferred: llmProviderEnum.nullable(),
  model: z
    .string()
    .trim()
    .max(100)
    .refine((v) => v === "" || (v.length >= 5 && /[-/.]/.test(v)), {
      message:
        "Model ID must be empty or a full provider slug (e.g. claude-sonnet-4-20250514, gpt-4o, gemini-2.0-flash).",
    })
    .transform((v) => (v === "" ? null : v))
    .nullish(),
  // When true, any claude-bound pulse runs via the local `claude` CLI using
  // the user's Claude Code / Pro subscription. Bypasses vault keys entirely.
  useClaudeCli: z.boolean().optional(),
  // Same for Codex (OpenAI ChatGPT CLI) and Gemini (Google CLI).
  useCodexCli: z.boolean().optional(),
  useGeminiCli: z.boolean().optional(),
});

router.get(
  "/organisations/:orgId/settings/llm",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  async (req: Request, res: Response) => {
    const db = getDatabase();
    const [org] = await db
      .select({ settings: organisations.settings })
      .from(organisations)
      .where(eq(organisations.id, req.organisationId!))
      .limit(1);
    const settings = (org?.settings as Record<string, unknown>) ?? {};
    const llm = (settings.llm as { preferred?: string; model?: string; useClaudeCli?: boolean; useCodexCli?: boolean; useGeminiCli?: boolean } | null) ?? null;
    res.json({
      preferred: llm?.preferred ?? null,
      model: llm?.model ?? null,
      useClaudeCli: llm?.useClaudeCli ?? false,
      useCodexCli: llm?.useCodexCli ?? false,
      useGeminiCli: llm?.useGeminiCli ?? false,
    });
  },
);

router.put(
  "/organisations/:orgId/settings/llm",
  authenticate,
  tenantContext,
  validate({ params: orgParams, body: putLlmBody }),
  requirePermission("vault", "write"),
  auditWrite("org_settings", "update_llm"),
  async (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof putLlmBody>;
    const db = getDatabase();
    const [existing] = await db
      .select({ settings: organisations.settings })
      .from(organisations)
      .where(eq(organisations.id, req.organisationId!))
      .limit(1);

    const currentSettings = (existing?.settings as Record<string, unknown>) ?? {};
    const currentLlm = (currentSettings.llm as Record<string, unknown>) ?? {};
    const nextSettings = {
      ...currentSettings,
      llm: {
        ...currentLlm,
        preferred: body.preferred,
        model: body.model ?? null,
        ...(body.useClaudeCli !== undefined ? { useClaudeCli: body.useClaudeCli } : {}),
        ...(body.useCodexCli !== undefined ? { useCodexCli: body.useCodexCli } : {}),
        ...(body.useGeminiCli !== undefined ? { useGeminiCli: body.useGeminiCli } : {}),
      },
    };

    await db
      .update(organisations)
      .set({ settings: nextSettings, updatedAt: new Date() })
      .where(eq(organisations.id, req.organisationId!));

    res.json({
      preferred: body.preferred,
      model: body.model ?? null,
      useClaudeCli: body.useClaudeCli ?? (currentLlm.useClaudeCli as boolean) ?? false,
      useCodexCli: body.useCodexCli ?? (currentLlm.useCodexCli as boolean) ?? false,
      useGeminiCli: body.useGeminiCli ?? (currentLlm.useGeminiCli as boolean) ?? false,
    });
  },
);

// ── Live provider quotas ────────────────────────────────────────────────────
// Reads the user's OAuth token (vault or local ~/.claude/.credentials.json
// fallback) and calls Anthropic's usage endpoint so the UI can show actual
// session + weekly windows. Returns ok:false with a human message if the
// user hasn't configured OAuth or the endpoint is rate-limited.

interface QuotaWindow {
  label: string;
  usedPercent: number | null;
  resetsAt: string | null;
  valueLabel: string | null;
  detail: string | null;
}

interface AnthropicUsageWindow {
  utilization?: number | null;
  resets_at?: string | null;
}
interface AnthropicExtraUsage {
  is_enabled?: boolean | null;
  monthly_limit?: number | null;
  used_credits?: number | null;
  utilization?: number | null;
  currency?: string | null;
}
interface AnthropicUsageResponse {
  five_hour?: AnthropicUsageWindow | null;
  seven_day?: AnthropicUsageWindow | null;
  seven_day_sonnet?: AnthropicUsageWindow | null;
  seven_day_opus?: AnthropicUsageWindow | null;
  extra_usage?: AnthropicExtraUsage | null;
}

function toPct(u: number | null | undefined): number | null {
  if (u == null) return null;
  return Math.min(100, Math.round(u * 100));
}

function formatCurrency(value: number, code: string | null | undefined): string {
  const ccy = typeof code === "string" && code.trim().length > 0 ? code.trim().toUpperCase() : "USD";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: ccy,
    maximumFractionDigits: 2,
  }).format(value);
}

async function readClaudeTokenFromLocalCredentials(): Promise<string | null> {
  try {
    const { readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const os = await import("node:os");
    const configDir = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");
    for (const name of [".credentials.json", "credentials.json"]) {
      try {
        const raw = await readFile(path.join(configDir, name), "utf8");
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const oauth = parsed.claudeAiOauth as Record<string, unknown> | undefined;
        const token = typeof oauth?.accessToken === "string" ? oauth.accessToken : null;
        if (token && token.length > 0) return token;
      } catch {
        // try next file name
      }
    }
  } catch {
    // fs/os not importable in this context (edge runtime?); fall through
  }
  return null;
}

async function fetchAnthropicQuota(token: string): Promise<QuotaWindow[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch("https://api.anthropic.com/api/oauth/usage", {
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "oauth-2025-04-20",
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`anthropic usage returned ${res.status}`);
    const body = (await res.json()) as AnthropicUsageResponse;
    const out: QuotaWindow[] = [];
    if (body.five_hour != null) out.push({ label: "Current session", usedPercent: toPct(body.five_hour.utilization), resetsAt: body.five_hour.resets_at ?? null, valueLabel: null, detail: null });
    if (body.seven_day != null) out.push({ label: "Current week (all models)", usedPercent: toPct(body.seven_day.utilization), resetsAt: body.seven_day.resets_at ?? null, valueLabel: null, detail: null });
    if (body.seven_day_sonnet != null) out.push({ label: "Current week (Sonnet only)", usedPercent: toPct(body.seven_day_sonnet.utilization), resetsAt: body.seven_day_sonnet.resets_at ?? null, valueLabel: null, detail: null });
    if (body.seven_day_opus != null) out.push({ label: "Current week (Opus only)", usedPercent: toPct(body.seven_day_opus.utilization), resetsAt: body.seven_day_opus.resets_at ?? null, valueLabel: null, detail: null });
    if (body.extra_usage != null) {
      const ml = body.extra_usage.monthly_limit;
      const uc = body.extra_usage.used_credits;
      const label =
        body.extra_usage.is_enabled === false
          ? "Not enabled"
          : typeof ml === "number" && typeof uc === "number"
            ? `${formatCurrency(uc, body.extra_usage.currency)} / ${formatCurrency(ml, body.extra_usage.currency)}`
            : null;
      out.push({
        label: "Extra usage",
        usedPercent: body.extra_usage.is_enabled === false ? null : toPct(body.extra_usage.utilization),
        resetsAt: null,
        valueLabel: label,
        detail: body.extra_usage.is_enabled === false ? "Extra usage not enabled" : "Monthly extra usage pool",
      });
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}

// ── CLI auth status ────────────────────────────────────────────────────────
// Probes the local CLIs (claude / codex / gemini) for installation + auth
// status, so Settings can show a "✓ Connecté via claude.ai (Pro)" indicator
// instead of a blind checkbox. Each CLI has its own status command.

interface CliAuthStatus {
  provider: "claude" | "codex" | "gemini";
  installed: boolean;
  version: string | null;
  loggedIn: boolean | null;
  authMethod: string | null;
  subscriptionType: string | null;
  error: string | null;
}

async function probeCli(binary: string): Promise<{ installed: boolean; version: string | null; error: string | null }> {
  try {
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const exec = promisify(execFile);
    const { stdout } = await exec(binary, ["--version"], { timeout: 5_000, maxBuffer: 64 * 1024 });
    return { installed: true, version: stdout.trim(), error: null };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "ENOENT") return { installed: false, version: null, error: null };
    return { installed: false, version: null, error: err instanceof Error ? err.message : String(err) };
  }
}

async function probeClaudeAuth(): Promise<Pick<CliAuthStatus, "loggedIn" | "authMethod" | "subscriptionType">> {
  try {
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const exec = promisify(execFile);
    const { stdout } = await exec("claude", ["auth", "status"], { timeout: 5_000, maxBuffer: 256 * 1024 });
    const parsed = JSON.parse(stdout) as Record<string, unknown>;
    return {
      loggedIn: parsed.loggedIn === true,
      authMethod: typeof parsed.authMethod === "string" ? parsed.authMethod : null,
      subscriptionType: typeof parsed.subscriptionType === "string" ? parsed.subscriptionType : null,
    };
  } catch {
    return { loggedIn: null, authMethod: null, subscriptionType: null };
  }
}

router.get(
  "/organisations/:orgId/cli-auth-status",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  async (_req: Request, res: Response) => {
    const [claudeProbe, codexProbe, geminiProbe, claudeAuth] = await Promise.all([
      probeCli("claude"),
      probeCli("codex"),
      probeCli("gemini"),
      probeClaudeAuth(),
    ]);
    const statuses: CliAuthStatus[] = [
      {
        provider: "claude",
        installed: claudeProbe.installed,
        version: claudeProbe.version,
        loggedIn: claudeProbe.installed ? claudeAuth.loggedIn : null,
        authMethod: claudeAuth.authMethod,
        subscriptionType: claudeAuth.subscriptionType,
        error: claudeProbe.error,
      },
      {
        provider: "codex",
        installed: codexProbe.installed,
        version: codexProbe.version,
        loggedIn: null,
        authMethod: null,
        subscriptionType: null,
        error: codexProbe.error,
      },
      {
        provider: "gemini",
        installed: geminiProbe.installed,
        version: geminiProbe.version,
        loggedIn: null,
        authMethod: null,
        subscriptionType: null,
        error: geminiProbe.error,
      },
    ];
    res.json({ data: statuses });
  },
);

router.get(
  "/organisations/:orgId/quotas/anthropic",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  requirePermission("vault", "read"),
  async (req: Request, res: Response) => {
    // Priority: vault OAuth token (per-org) > local CLI credentials (shared)
    const vaultToken = await getSecret(req.organisationId!, "api-keys", "anthropic-oauth").catch(() => null);
    const token = vaultToken ?? (await readClaudeTokenFromLocalCredentials());
    if (!token) {
      res.json({
        ok: false,
        source: null,
        windows: [],
        error: "Aucun token OAuth disponible. Ajoute-en un dans « Clés API » ou exécute `claude login` sur ce serveur.",
      });
      return;
    }
    try {
      const windows = await fetchAnthropicQuota(token);
      res.json({
        ok: true,
        source: vaultToken ? "vault-oauth" : "local-cli",
        windows,
        error: null,
      });
    } catch (err) {
      res.json({
        ok: false,
        source: vaultToken ? "vault-oauth" : "local-cli",
        windows: [],
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },
);

export default router;
