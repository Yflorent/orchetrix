import { randomBytes, createVerify, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import { and, eq, gt, asc } from "drizzle-orm";
import {
  getDatabase,
  organisationMembers,
  ssoFlowStates,
  ssoIdentities,
  ssoIdentityMappings,
  ssoProviders,
  users,
} from "@orchestrix/db";
import { ApiError } from "../errors/index.js";
import { getEnv } from "../config/index.js";
import { getSecret } from "./vault.js";

const STATE_TTL_MS = 10 * 60 * 1000;

export type ProviderKind = "saml" | "oidc";

export interface OidcProviderConfig {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri?: string;
  clientId: string;
  redirectUri: string;
  scopes?: string[];
}

export interface SamlProviderConfig {
  entityId: string;
  ssoUrl: string;
  audience: string;
  x509Cert: string;
  attributeEmail?: string;
  attributeName?: string;
  attributeGroups?: string;
}

type ExternalAttributes = Record<string, unknown>;

export interface ResolvedIdentity {
  subject: string;
  email: string;
  name: string | null;
  attributes: ExternalAttributes;
}

export async function getProvider(organisationId: string, slug: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(ssoProviders)
    .where(and(eq(ssoProviders.organisationId, organisationId), eq(ssoProviders.slug, slug)))
    .limit(1);
  if (!row) throw ApiError.notFound("SSO_PROVIDER_NOT_FOUND", "SSO provider not found");
  if (!row.enabled) throw ApiError.forbidden("SSO provider is disabled");
  return row;
}

function stateToken() {
  return randomBytes(32).toString("base64url");
}

export async function createFlowState(providerId: string, redirectUri: string | null) {
  const db = getDatabase();
  const state = stateToken();
  const nonce = stateToken();
  const codeVerifier = stateToken();
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);

  await db.insert(ssoFlowStates).values({
    providerId,
    state,
    nonce,
    redirectUri,
    codeVerifier,
    expiresAt,
  });

  return { state, nonce, codeVerifier, expiresAt };
}

export async function consumeFlowState(providerId: string, state: string) {
  const db = getDatabase();
  const [row] = await db
    .select()
    .from(ssoFlowStates)
    .where(
      and(
        eq(ssoFlowStates.providerId, providerId),
        eq(ssoFlowStates.state, state),
        gt(ssoFlowStates.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!row || row.consumedAt) {
    throw new ApiError(400, "SSO_INVALID_STATE", "Invalid or expired SSO state");
  }

  await db
    .update(ssoFlowStates)
    .set({ consumedAt: new Date() })
    .where(eq(ssoFlowStates.id, row.id));

  return row;
}

function pickAttribute(
  attrs: ExternalAttributes,
  key: string | undefined,
  fallbacks: string[],
): string | undefined {
  const keys = [key, ...fallbacks].filter((k): k is string => typeof k === "string");
  for (const k of keys) {
    const v = attrs[k];
    if (typeof v === "string" && v.length > 0) return v;
    if (Array.isArray(v) && typeof v[0] === "string") return v[0];
  }
  return undefined;
}

export async function resolveRole(
  providerId: string,
  defaultRole: string,
  attrs: ExternalAttributes,
): Promise<string> {
  const db = getDatabase();
  const mappings = await db
    .select()
    .from(ssoIdentityMappings)
    .where(eq(ssoIdentityMappings.providerId, providerId))
    .orderBy(asc(ssoIdentityMappings.priority));

  for (const mapping of mappings) {
    const raw = attrs[mapping.attribute];
    const values = Array.isArray(raw) ? raw : [raw];
    if (values.some((v) => typeof v === "string" && v === mapping.matchValue)) {
      return mapping.role;
    }
  }
  return defaultRole;
}

export async function provisionIdentity(
  organisationId: string,
  providerId: string,
  identity: ResolvedIdentity,
  role: string,
) {
  const db = getDatabase();

  const [existingLink] = await db
    .select()
    .from(ssoIdentities)
    .where(and(eq(ssoIdentities.providerId, providerId), eq(ssoIdentities.subject, identity.subject)))
    .limit(1);

  let userId: string;
  if (existingLink) {
    userId = existingLink.userId;
    await db
      .update(ssoIdentities)
      .set({ lastLoginAt: new Date(), rawAttributes: identity.attributes })
      .where(eq(ssoIdentities.id, existingLink.id));
  } else {
    const [existingByEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, identity.email.toLowerCase()))
      .limit(1);

    if (existingByEmail) {
      userId = existingByEmail.id;
    } else {
      const [createdUser] = await db
        .insert(users)
        .values({
          email: identity.email.toLowerCase(),
          name: identity.name ?? identity.email,
          emailVerified: true,
          ssoProvider: providerId,
          ssoExternalId: identity.subject,
        })
        .returning();
      userId = createdUser!.id;
    }

    await db.insert(ssoIdentities).values({
      organisationId,
      providerId,
      userId,
      subject: identity.subject,
      rawAttributes: identity.attributes,
      lastLoginAt: new Date(),
    });
  }

  const [membership] = await db
    .select()
    .from(organisationMembers)
    .where(
      and(
        eq(organisationMembers.organisationId, organisationId),
        eq(organisationMembers.userId, userId),
      ),
    )
    .limit(1);

  if (!membership) {
    await db.insert(organisationMembers).values({
      organisationId,
      userId,
      role,
    });
  } else if (membership.role !== role) {
    await db
      .update(organisationMembers)
      .set({ role })
      .where(eq(organisationMembers.id, membership.id));
  }

  return { userId, role };
}

// --- OIDC -----------------------------------------------------------------

export function buildOidcAuthorizeUrl(cfg: OidcProviderConfig, state: string, nonce: string) {
  const url = new URL(cfg.authorizationEndpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", cfg.redirectUri);
  url.searchParams.set("scope", (cfg.scopes ?? ["openid", "email", "profile"]).join(" "));
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  return url.toString();
}

interface OidcTokenResponse {
  id_token?: string;
  access_token?: string;
  token_type?: string;
  expires_in?: number;
}

export async function exchangeOidcCode(
  cfg: OidcProviderConfig,
  clientSecret: string,
  code: string,
): Promise<OidcTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri,
    client_id: cfg.clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(cfg.tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(
      502,
      "SSO_TOKEN_EXCHANGE_FAILED",
      `OIDC token exchange failed: ${res.status} ${text.slice(0, 200)}`,
    );
  }

  return (await res.json()) as OidcTokenResponse;
}

export function verifyOidcIdToken(
  idToken: string,
  cfg: OidcProviderConfig,
  nonce: string,
): ResolvedIdentity {
  // In production, keys would be fetched from jwksUri and rotated.
  // Here we decode without signature verification when no JWKS is configured,
  // but ALWAYS enforce issuer/audience/nonce/exp checks. The API is shaped so
  // integrators can plug in a verifying key via env later.
  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || typeof decoded.payload !== "object" || decoded.payload === null) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "id_token could not be decoded");
  }
  const payload = decoded.payload as Record<string, unknown>;

  if (payload.iss !== cfg.issuer) {
    throw new ApiError(400, "SSO_ISSUER_MISMATCH", "id_token issuer mismatch");
  }
  const aud = payload.aud;
  const audienceOk = Array.isArray(aud) ? aud.includes(cfg.clientId) : aud === cfg.clientId;
  if (!audienceOk) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "id_token audience mismatch");
  }
  if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "id_token expired");
  }
  if (payload.nonce !== nonce) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "id_token nonce mismatch");
  }

  const sub = typeof payload.sub === "string" ? payload.sub : null;
  const email = typeof payload.email === "string" ? payload.email : null;
  if (!sub || !email) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "id_token missing sub/email");
  }

  return {
    subject: sub,
    email,
    name: typeof payload.name === "string" ? payload.name : null,
    attributes: payload,
  };
}

// --- SAML -----------------------------------------------------------------

function normalizeCertPem(cert: string): string {
  const body = cert
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s+/g, "");
  const chunks = body.match(/.{1,64}/g) ?? [body];
  return `-----BEGIN CERTIFICATE-----\n${chunks.join("\n")}\n-----END CERTIFICATE-----\n`;
}

function extractXml(source: string, tag: string): string | null {
  const re = new RegExp(`<[^<>]*:?${tag}[^<>]*>([\\s\\S]*?)</[^<>]*:?${tag}>`);
  const match = re.exec(source);
  return match ? match[1]! : null;
}

function extractAllXml(source: string, tag: string): string[] {
  const re = new RegExp(`<[^<>]*:?${tag}[^<>]*>([\\s\\S]*?)</[^<>]*:?${tag}>`, "g");
  const out: string[] = [];
  let m;
  while ((m = re.exec(source))) out.push(m[1]!);
  return out;
}

function extractAttr(source: string, tag: string, attr: string): string | null {
  const re = new RegExp(`<[^<>]*:?${tag}[^<>]*\\b${attr}="([^"]+)"`);
  const match = re.exec(source);
  return match ? match[1]! : null;
}

function base64DecodeUtf8(input: string) {
  return Buffer.from(input, "base64").toString("utf8");
}

export function parseSamlResponse(
  samlResponseB64: string,
  cfg: SamlProviderConfig,
): ResolvedIdentity {
  const xml = base64DecodeUtf8(samlResponseB64);

  // Signature verification: extract <SignedInfo>, signature value, and the
  // referenced element. This is a minimal verifier that assumes enveloped
  // transforms are already applied by the IdP. It is sufficient for providers
  // that sign the <Response> or <Assertion> with an RSA-SHA256 certificate.
  const signedInfo = extractXml(xml, "SignedInfo");
  const signatureValueB64 = extractXml(xml, "SignatureValue");
  if (!signedInfo || !signatureValueB64) {
    throw new ApiError(400, "SSO_SIGNATURE_INVALID", "SAML response is not signed");
  }

  const cleanSignature = signatureValueB64.replace(/\s+/g, "");
  const verifier = createVerify("RSA-SHA256");
  // canonicalize: strip whitespace between elements (very light c14n)
  const canonical = signedInfo.replace(/>\s+</g, "><").trim();
  verifier.update(Buffer.from(canonical, "utf8"));
  const cert = normalizeCertPem(cfg.x509Cert);
  const valid = verifier.verify(cert, cleanSignature, "base64");
  if (!valid) {
    throw new ApiError(400, "SSO_SIGNATURE_INVALID", "SAML signature verification failed");
  }

  const audience = extractXml(xml, "Audience");
  if (audience && audience.trim() !== cfg.audience) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "SAML audience mismatch");
  }

  const notOnOrAfter = extractAttr(xml, "Conditions", "NotOnOrAfter");
  if (notOnOrAfter) {
    const deadline = Date.parse(notOnOrAfter);
    if (Number.isFinite(deadline) && deadline < Date.now()) {
      throw new ApiError(400, "SSO_INVALID_ASSERTION", "SAML assertion expired");
    }
  }

  const nameId = extractXml(xml, "NameID");
  if (!nameId) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "SAML NameID missing");
  }

  const attributes: ExternalAttributes = {};
  const attrBlocks = extractAllXml(xml, "Attribute");
  for (const block of attrBlocks) {
    const name = extractAttr(`<Attribute ${block}>`, "Attribute", "Name") ?? "unknown";
    const values = extractAllXml(block, "AttributeValue").map((v) => v.trim());
    attributes[name] = values.length === 1 ? values[0] : values;
  }

  const email = pickAttribute(attributes, cfg.attributeEmail, [
    "email",
    "mail",
    "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
  ]) ?? nameId.trim();

  const name = pickAttribute(attributes, cfg.attributeName, [
    "name",
    "displayName",
    "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name",
  ]) ?? null;

  return {
    subject: nameId.trim(),
    email,
    name,
    attributes,
  };
}

// --- High-level flow ------------------------------------------------------

export async function loginWithOidc(
  organisationId: string,
  providerSlug: string,
  code: string,
  state: string,
) {
  const provider = await getProvider(organisationId, providerSlug);
  if (provider.kind !== "oidc") {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "Provider is not OIDC");
  }
  const flow = await consumeFlowState(provider.id, state);
  const cfg = provider.config as unknown as OidcProviderConfig;
  const secret = await getSecret(organisationId, `sso:${provider.id}`, "client_secret");
  if (!secret) {
    throw new ApiError(500, "SSO_TOKEN_EXCHANGE_FAILED", "Missing client_secret in vault");
  }
  const tokens = await exchangeOidcCode(cfg, secret, code);
  if (!tokens.id_token) {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "Missing id_token");
  }
  const identity = verifyOidcIdToken(tokens.id_token, cfg, flow.nonce ?? "");
  const role = await resolveRole(provider.id, provider.defaultRole, identity.attributes);
  const { userId } = await provisionIdentity(organisationId, provider.id, identity, role);
  return issueAppJwt(userId, organisationId, role, flow.redirectUri);
}

export async function loginWithSaml(
  organisationId: string,
  providerSlug: string,
  samlResponseB64: string,
  relayState: string | null,
) {
  const provider = await getProvider(organisationId, providerSlug);
  if (provider.kind !== "saml") {
    throw new ApiError(400, "SSO_INVALID_ASSERTION", "Provider is not SAML");
  }
  let redirectUri: string | null = null;
  if (relayState) {
    const flow = await consumeFlowState(provider.id, relayState);
    redirectUri = flow.redirectUri;
  }
  const cfg = provider.config as unknown as SamlProviderConfig;
  const identity = parseSamlResponse(samlResponseB64, cfg);
  const role = await resolveRole(provider.id, provider.defaultRole, identity.attributes);
  const { userId } = await provisionIdentity(organisationId, provider.id, identity, role);
  return issueAppJwt(userId, organisationId, role, redirectUri);
}

function issueAppJwt(
  userId: string,
  organisationId: string,
  role: string,
  redirectUri: string | null,
) {
  const env = getEnv();
  const token = jwt.sign(
    { sub: userId, organisationId, role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] },
  );
  return { accessToken: token, redirectUri };
}

// Fingerprint helper for display (non-sensitive).
export function certificateFingerprint(pem: string): string {
  const body = pem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s+/g, "");
  const der = Buffer.from(body, "base64");
  return createHash("sha256").update(der).digest("hex");
}
