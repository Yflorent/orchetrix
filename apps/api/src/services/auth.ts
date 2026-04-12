import { randomUUID, createHash } from "node:crypto";
import * as bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { eq, and, gt } from "drizzle-orm";
import { getDatabase, users, sessions, organisationMembers } from "@orchestrix/db";
import { getEnv } from "../config/index.js";
import { ApiError } from "../errors/index.js";
import type { JwtPayload } from "../middleware/auth.js";

const BCRYPT_ROUNDS = 12;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function parseExpiry(spec: string): Date {
  const match = /^(\d+)([smhd])$/.exec(spec);
  if (!match) return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const value = parseInt(match[1]!, 10);
  const unit = match[2]!;
  const ms = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit]!;
  return new Date(Date.now() + value * ms);
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

function signTokenPair(userId: string, organisationId?: string, role?: string): TokenPair {
  const env = getEnv();
  const payload: JwtPayload = { sub: userId };
  if (organisationId) payload.organisationId = organisationId;
  if (role) payload.role = role;

  const accessToken = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
  const refreshToken = randomUUID();
  return { accessToken, refreshToken };
}

export async function register(email: string, password: string, name: string) {
  const db = getDatabase();

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  if (existing.length > 0) {
    throw ApiError.conflict("AUTH_EMAIL_EXISTS", "Email already registered");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const [user] = await db
    .insert(users)
    .values({
      email: email.toLowerCase(),
      passwordHash,
      name,
    })
    .returning({ id: users.id, email: users.email, name: users.name });

  return user!;
}

export async function login(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
  const db = getDatabase();
  const env = getEnv();

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  if (!user?.passwordHash) {
    throw new ApiError(401, "AUTH_INVALID_CREDENTIALS", "Invalid email or password");
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, "AUTH_INVALID_CREDENTIALS", "Invalid email or password");
  }

  const membership = await db
    .select({ organisationId: organisationMembers.organisationId, role: organisationMembers.role })
    .from(organisationMembers)
    .where(eq(organisationMembers.userId, user.id))
    .limit(1);

  const orgId = membership[0]?.organisationId;
  const role = membership[0]?.role;

  const { accessToken, refreshToken } = signTokenPair(user.id, orgId, role);

  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    ipAddress: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    expiresAt: parseExpiry(env.JWT_REFRESH_EXPIRES_IN),
  });

  return {
    accessToken,
    refreshToken,
    user: { id: user.id, email: user.email, name: user.name },
  };
}

export async function refresh(refreshToken: string, meta: { ip?: string; userAgent?: string }) {
  const db = getDatabase();
  const env = getEnv();
  const tokenHash = hashToken(refreshToken);

  const [session] = await db
    .select({
      id: sessions.id,
      userId: sessions.userId,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1);

  if (!session) {
    throw new ApiError(401, "AUTH_SESSION_EXPIRED", "Refresh token invalid or expired");
  }

  await db.delete(sessions).where(eq(sessions.id, session.id));

  const membership = await db
    .select({ organisationId: organisationMembers.organisationId, role: organisationMembers.role })
    .from(organisationMembers)
    .where(eq(organisationMembers.userId, session.userId))
    .limit(1);

  const orgId = membership[0]?.organisationId;
  const role = membership[0]?.role;

  const pair = signTokenPair(session.userId, orgId, role);

  await db.insert(sessions).values({
    userId: session.userId,
    tokenHash: hashToken(pair.refreshToken),
    ipAddress: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    expiresAt: parseExpiry(env.JWT_REFRESH_EXPIRES_IN),
  });

  return { accessToken: pair.accessToken, refreshToken: pair.refreshToken };
}

export async function logout(refreshToken: string) {
  const db = getDatabase();
  const tokenHash = hashToken(refreshToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}
