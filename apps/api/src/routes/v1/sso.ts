import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDatabase, ssoIdentityMappings, ssoProviders } from "@orchestrix/db";
import { authenticate } from "../../middleware/auth.js";
import { resolveDefaultOrgId, tenantContext } from "../../middleware/tenant.js";
import { validate } from "../../middleware/validation.js";
import { requirePermission } from "../../middleware/permission.js";
import { ApiError } from "../../errors/index.js";
import { auditWrite } from "../../middleware/audit-write.js";
import {
  buildOidcAuthorizeUrl,
  createFlowState,
  getProvider,
  loginWithOidc,
  loginWithSaml,
  type OidcProviderConfig,
  type SamlProviderConfig,
} from "../../services/sso.js";
import { putSecret } from "../../services/vault.js";

const router = Router();
router.param("orgId", resolveDefaultOrgId);

const orgParams = z.object({ orgId: z.string().uuid() });
const providerParams = z.object({
  orgId: z.string().uuid(),
  slug: z.string().min(1).max(64),
});
const mappingParams = z.object({
  orgId: z.string().uuid(),
  slug: z.string().min(1).max(64),
  mappingId: z.string().uuid(),
});

const oidcConfigSchema = z.object({
  issuer: z.string().url(),
  authorizationEndpoint: z.string().url(),
  tokenEndpoint: z.string().url(),
  jwksUri: z.string().url().optional(),
  clientId: z.string().min(1),
  redirectUri: z.string().url(),
  scopes: z.array(z.string()).optional(),
});

const samlConfigSchema = z.object({
  entityId: z.string().min(1),
  ssoUrl: z.string().url(),
  audience: z.string().min(1),
  x509Cert: z.string().min(1),
  attributeEmail: z.string().optional(),
  attributeName: z.string().optional(),
  attributeGroups: z.string().optional(),
});

const createProviderBody = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("oidc"),
    slug: z.string().min(1).max(64),
    displayName: z.string().min(1).max(255),
    enabled: z.boolean().default(true),
    defaultRole: z.string().min(1).max(50).default("member"),
    autoProvision: z.boolean().default(true),
    config: oidcConfigSchema,
    clientSecret: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal("saml"),
    slug: z.string().min(1).max(64),
    displayName: z.string().min(1).max(255),
    enabled: z.boolean().default(true),
    defaultRole: z.string().min(1).max(50).default("member"),
    autoProvision: z.boolean().default(true),
    config: samlConfigSchema,
  }),
]);

const updateProviderBody = z.object({
  displayName: z.string().min(1).max(255).optional(),
  enabled: z.boolean().optional(),
  defaultRole: z.string().min(1).max(50).optional(),
  autoProvision: z.boolean().optional(),
  config: z.union([oidcConfigSchema, samlConfigSchema]).optional(),
  clientSecret: z.string().min(1).optional(),
});

const mappingBody = z.object({
  attribute: z.string().min(1).max(128),
  matchValue: z.string().min(1).max(255),
  role: z.string().min(1).max(50),
  priority: z.number().int().min(0).default(0),
});

const oidcStartQuery = z.object({ redirectUri: z.string().url().optional() });
const oidcCallbackQuery = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});
const samlAcsBody = z.object({
  SAMLResponse: z.string().min(1),
  RelayState: z.string().optional(),
});

function requireAdmin(req: Request) {
  const role = req.user?.role;
  if (role !== "admin" && role !== "owner") {
    throw ApiError.forbidden("SSO admin role required");
  }
}

// Provider CRUD -----------------------------------------------------------

router.get(
  "/organisations/:orgId/sso/providers",
  authenticate,
  tenantContext,
  validate({ params: orgParams }),
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const db = getDatabase();
    const rows = await db
      .select()
      .from(ssoProviders)
      .where(eq(ssoProviders.organisationId, req.organisationId!));
    res.json({ items: rows });
  },
);

router.post(
  "/organisations/:orgId/sso/providers",
  authenticate,
  tenantContext,
  validate({ params: orgParams, body: createProviderBody }),
  requirePermission("governance", "manage"),
  auditWrite("sso_provider"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const body = req.body as z.infer<typeof createProviderBody>;
    const db = getDatabase();
    const [row] = await db
      .insert(ssoProviders)
      .values({
        organisationId: req.organisationId!,
        slug: body.slug,
        displayName: body.displayName,
        kind: body.kind,
        enabled: body.enabled,
        defaultRole: body.defaultRole,
        autoProvision: body.autoProvision,
        config: body.config as unknown as Record<string, unknown>,
      })
      .returning();

    if (body.kind === "oidc" && body.clientSecret) {
      await putSecret({
        organisationId: req.organisationId!,
        scope: `sso:${row!.id}`,
        name: "client_secret",
        value: body.clientSecret,
      });
    }

    res.status(201).json(row);
  },
);

router.patch(
  "/organisations/:orgId/sso/providers/:slug",
  authenticate,
  tenantContext,
  validate({ params: providerParams, body: updateProviderBody }),
  requirePermission("governance", "manage"),
  auditWrite("sso_provider"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { slug } = req.params as z.infer<typeof providerParams>;
    const body = req.body as z.infer<typeof updateProviderBody>;
    const db = getDatabase();

    const [current] = await db
      .select()
      .from(ssoProviders)
      .where(and(eq(ssoProviders.organisationId, req.organisationId!), eq(ssoProviders.slug, slug)))
      .limit(1);
    if (!current) throw ApiError.notFound("SSO_PROVIDER_NOT_FOUND", "Provider not found");

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (body.displayName !== undefined) patch.displayName = body.displayName;
    if (body.enabled !== undefined) patch.enabled = body.enabled;
    if (body.defaultRole !== undefined) patch.defaultRole = body.defaultRole;
    if (body.autoProvision !== undefined) patch.autoProvision = body.autoProvision;
    if (body.config !== undefined) patch.config = body.config as Record<string, unknown>;

    const [row] = await db
      .update(ssoProviders)
      .set(patch)
      .where(eq(ssoProviders.id, current.id))
      .returning();

    if (body.clientSecret && current.kind === "oidc") {
      await putSecret({
        organisationId: req.organisationId!,
        scope: `sso:${current.id}`,
        name: "client_secret",
        value: body.clientSecret,
      });
    }

    res.json(row);
  },
);

router.delete(
  "/organisations/:orgId/sso/providers/:slug",
  authenticate,
  tenantContext,
  validate({ params: providerParams }),
  requirePermission("governance", "manage"),
  auditWrite("sso_provider"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { slug } = req.params as z.infer<typeof providerParams>;
    const db = getDatabase();
    await db
      .delete(ssoProviders)
      .where(and(eq(ssoProviders.organisationId, req.organisationId!), eq(ssoProviders.slug, slug)));
    res.status(204).end();
  },
);

// Identity mappings -------------------------------------------------------

router.get(
  "/organisations/:orgId/sso/providers/:slug/mappings",
  authenticate,
  tenantContext,
  validate({ params: providerParams }),
  requirePermission("governance", "manage"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { slug } = req.params as z.infer<typeof providerParams>;
    const provider = await getProvider(req.organisationId!, slug);
    const db = getDatabase();
    const rows = await db
      .select()
      .from(ssoIdentityMappings)
      .where(eq(ssoIdentityMappings.providerId, provider.id));
    res.json({ items: rows });
  },
);

router.post(
  "/organisations/:orgId/sso/providers/:slug/mappings",
  authenticate,
  tenantContext,
  validate({ params: providerParams, body: mappingBody }),
  requirePermission("governance", "manage"),
  auditWrite("sso_mapping"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { slug } = req.params as z.infer<typeof providerParams>;
    const body = req.body as z.infer<typeof mappingBody>;
    const provider = await getProvider(req.organisationId!, slug);
    const db = getDatabase();
    const [row] = await db
      .insert(ssoIdentityMappings)
      .values({
        organisationId: req.organisationId!,
        providerId: provider.id,
        attribute: body.attribute,
        matchValue: body.matchValue,
        role: body.role,
        priority: body.priority,
      })
      .returning();
    res.status(201).json(row);
  },
);

router.delete(
  "/organisations/:orgId/sso/providers/:slug/mappings/:mappingId",
  authenticate,
  tenantContext,
  validate({ params: mappingParams }),
  requirePermission("governance", "manage"),
  auditWrite("sso_mapping"),
  async (req: Request, res: Response) => {
    requireAdmin(req);
    const { mappingId, slug } = req.params as z.infer<typeof mappingParams>;
    const provider = await getProvider(req.organisationId!, slug);
    const db = getDatabase();
    await db
      .delete(ssoIdentityMappings)
      .where(
        and(
          eq(ssoIdentityMappings.id, mappingId),
          eq(ssoIdentityMappings.providerId, provider.id),
        ),
      );
    res.status(204).end();
  },
);

// Authentication flows (public) ------------------------------------------

router.get(
  "/organisations/:orgId/sso/:slug/start",
  validate({ params: providerParams, query: oidcStartQuery }),
  async (req: Request, res: Response) => {
    const { orgId, slug } = req.params as z.infer<typeof providerParams>;
    const { redirectUri } = req.query as z.infer<typeof oidcStartQuery>;
    const provider = await getProvider(orgId, slug);
    const flow = await createFlowState(provider.id, redirectUri ?? null);

    if (provider.kind === "oidc") {
      const cfg = provider.config as unknown as OidcProviderConfig;
      const url = buildOidcAuthorizeUrl(cfg, flow.state, flow.nonce!);
      res.json({ authorizeUrl: url, state: flow.state });
      return;
    }

    const cfg = provider.config as unknown as SamlProviderConfig;
    res.json({
      ssoUrl: cfg.ssoUrl,
      relayState: flow.state,
      audience: cfg.audience,
    });
  },
);

router.get(
  "/organisations/:orgId/sso/:slug/oidc/callback",
  validate({ params: providerParams, query: oidcCallbackQuery }),
  async (req: Request, res: Response) => {
    const { orgId, slug } = req.params as z.infer<typeof providerParams>;
    const { code, state } = req.query as z.infer<typeof oidcCallbackQuery>;
    const result = await loginWithOidc(orgId, slug, code, state);
    res.json(result);
  },
);

router.post(
  "/organisations/:orgId/sso/:slug/saml/acs",
  validate({ params: providerParams, body: samlAcsBody }),
  async (req: Request, res: Response) => {
    const { orgId, slug } = req.params as z.infer<typeof providerParams>;
    const { SAMLResponse, RelayState } = req.body as z.infer<typeof samlAcsBody>;
    const result = await loginWithSaml(orgId, slug, SAMLResponse, RelayState ?? null);
    res.json(result);
  },
);

export default router;
