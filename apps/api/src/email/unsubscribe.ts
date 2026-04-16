import crypto from "node:crypto";
import { getEnv } from "../config/index.js";

export interface UnsubscribeTokenPayload {
  userId: string;
  organisationId: string | null;
  scope: "all" | "event_type" | "organisation";
  eventType?: string;
  issuedAt: number;
}

const SEPARATOR = ".";

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64url(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

function sign(payload: string, secret: string): string {
  return base64url(crypto.createHmac("sha256", secret).update(payload).digest());
}

export function createUnsubscribeToken(payload: Omit<UnsubscribeTokenPayload, "issuedAt">): string {
  const env = getEnv();
  const full: UnsubscribeTokenPayload = { ...payload, issuedAt: Date.now() };
  const encoded = base64url(JSON.stringify(full));
  const signature = sign(encoded, env.EMAIL_UNSUBSCRIBE_SECRET);
  return `${encoded}${SEPARATOR}${signature}`;
}

export function verifyUnsubscribeToken(token: string): UnsubscribeTokenPayload | null {
  const env = getEnv();
  const [encoded, signature] = token.split(SEPARATOR);
  if (!encoded || !signature) return null;
  const expected = sign(encoded, env.EMAIL_UNSUBSCRIBE_SECRET);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(fromBase64url(encoded).toString("utf8")) as UnsubscribeTokenPayload;
    if (!parsed.userId || !parsed.scope) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrl(
  userId: string,
  organisationId: string | null,
  opts: { scope: "all" | "event_type" | "organisation"; eventType?: string } = { scope: "organisation" },
): string {
  const env = getEnv();
  const token = createUnsubscribeToken({
    userId,
    organisationId,
    scope: opts.scope,
    eventType: opts.eventType,
  });
  return `${env.EMAIL_APP_URL.replace(/\/$/, "")}/email/unsubscribe/${token}`;
}

export function buildPreferencesUrl(organisationId: string | null): string {
  const env = getEnv();
  const base = env.EMAIL_APP_URL.replace(/\/$/, "");
  return organisationId
    ? `${base}/organisations/${organisationId}/settings/notifications`
    : `${base}/settings/notifications`;
}
