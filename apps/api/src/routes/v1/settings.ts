import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { ApiError } from "../../errors/index.js";
import {
  deleteSecret,
  listSecrets,
  putSecret,
} from "../../services/vault.js";

const router = Router();

const SCOPE = "api-keys";

const orgParams = z.object({ orgId: z.string().uuid() });
const providerParams = z.object({
  orgId: z.string().uuid(),
  provider: z.string().min(1).max(64),
});

const providers = ["anthropic", "openai", "google", "custom"] as const;
type Provider = (typeof providers)[number];

const putBody = z.object({
  apiKey: z.string().min(1),
  provider: z.enum(providers),
  label: z.string().max(128).optional(),
  baseUrl: z.string().url().optional(),
});

const testBody = z.object({
  provider: z.enum(providers),
  apiKey: z.string().min(1),
  baseUrl: z.string().url().optional(),
});

function requireAdmin(req: Request) {
  const role = req.user?.role;
  if (role !== "admin" && role !== "owner") {
    throw ApiError.forbidden("Admin role required for API key management");
  }
}

function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return key.slice(0, 4) + "••••" + key.slice(-4);
}

async function testProviderConnection(
  provider: Provider,
  apiKey: string,
  baseUrl?: string,
): Promise<{ success: boolean; message: string }> {
  try {
    let url: string;
    const headers: Record<string, string> = {};

    switch (provider) {
      case "anthropic":
        url = "https://api.anthropic.com/v1/messages";
        headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = "2023-06-01";
        headers["content-type"] = "application/json";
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
      method: provider === "anthropic" ? "POST" : "GET",
      headers,
      signal: controller.signal,
      ...(provider === "anthropic"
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

    if (res.ok || (provider === "anthropic" && res.status < 500)) {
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
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const rows = await listSecrets(req.organisationId!, SCOPE);
    const items = rows.map((r) => ({
      id: r.id,
      provider: r.name,
      label: (r.metadata as Record<string, unknown>)?.label ?? r.name,
      baseUrl: (r.metadata as Record<string, unknown>)?.baseUrl ?? null,
      maskedKey: (r.metadata as Record<string, unknown>)?.maskedKey ?? "••••••••",
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
    res.json({ items });
  },
);

router.put(
  "/organisations/:orgId/settings/api-keys/:provider",
  authenticate,
  tenantContext,
  validate({ params: providerParams, body: putBody }),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { provider } = req.params as z.infer<typeof providerParams>;
    const body = req.body as z.infer<typeof putBody>;

    const id = await putSecret({
      organisationId: req.organisationId!,
      scope: SCOPE,
      name: provider,
      value: body.apiKey,
      metadata: {
        provider: body.provider,
        label: body.label ?? provider,
        baseUrl: body.baseUrl ?? null,
        maskedKey: maskKey(body.apiKey),
      },
    });

    res.status(201).json({ id, provider });
  },
);

router.delete(
  "/organisations/:orgId/settings/api-keys/:provider",
  authenticate,
  tenantContext,
  validate({ params: providerParams }),
  async (req: Request, res: Response) => {
    requireAdmin(req);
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
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const body = req.body as z.infer<typeof testBody>;
    const result = await testProviderConnection(body.provider, body.apiKey, body.baseUrl);
    res.json(result);
  },
);

export default router;
