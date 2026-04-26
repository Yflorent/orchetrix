import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { and, desc, eq, lt } from "drizzle-orm";
import {
  getDatabase,
  vaultKeys,
  vaultSecrets,
} from "@orchestrix/db";
import { getEnv } from "../config/index.js";
import { ApiError } from "../errors/index.js";

const ALGORITHM = "aes-256-gcm";
const KEY_SIZE = 32;
const IV_SIZE = 12;

interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
}

function getRootKey(): Buffer {
  const env = getEnv();
  // Derive a 32-byte key from the configured root secret. We accept a base64
  // 32-byte value for production and fall back to SHA-256 of the raw string.
  const raw = env.VAULT_ROOT_KEY;
  if (/^[A-Za-z0-9+/=]+$/.test(raw) && Buffer.from(raw, "base64").length === KEY_SIZE) {
    return Buffer.from(raw, "base64");
  }
  return createHash("sha256").update(raw).digest();
}

function encryptWithKey(plaintext: Buffer, key: Buffer): EncryptedBlob {
  const iv = randomBytes(IV_SIZE);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: ct.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

function decryptWithKey(blob: EncryptedBlob, key: Buffer): Buffer {
  const iv = Buffer.from(blob.iv, "base64");
  const ct = Buffer.from(blob.ciphertext, "base64");
  const tag = Buffer.from(blob.authTag, "base64");
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

async function loadKek(organisationId: string, version: number): Promise<Buffer> {
  const db = getDatabase();
  const rows = await db
    .select()
    .from(vaultKeys)
    .where(and(eq(vaultKeys.organisationId, organisationId), eq(vaultKeys.version, version)))
    .limit(1);
  const row = rows[0];
  if (!row) throw ApiError.notFound("VAULT_KEY_NOT_FOUND", `Missing KEK v${version}`);
  const root = getRootKey();
  return decryptWithKey(
    { ciphertext: row.wrappedKey, iv: row.wrapIv, authTag: row.wrapTag },
    root,
  );
}

async function getOrCreateActiveKek(organisationId: string) {
  const db = getDatabase();
  const active = await db
    .select()
    .from(vaultKeys)
    .where(and(eq(vaultKeys.organisationId, organisationId), eq(vaultKeys.status, "active")))
    .orderBy(desc(vaultKeys.version))
    .limit(1);

  if (active[0]) {
    try {
      const key = await loadKek(organisationId, active[0].version);
      return { version: active[0].version, key };
    } catch (err) {
      // KEK was wrapped under a different VAULT_ROOT_KEY (dev-only case:
      // operator restarted with a different root secret). In production we
      // must never silently rotate — throw. In dev we retire the broken KEK,
      // orphan its (now-unreadable) secrets, and mint a fresh one so the UI
      // keeps working. The old secrets are discarded because they're useless
      // without the previous root key.
      if (getEnv().NODE_ENV === "production") {
        throw err;
      }
      await db
        .update(vaultKeys)
        .set({ status: "retired", retiredAt: new Date() })
        .where(
          and(
            eq(vaultKeys.organisationId, organisationId),
            eq(vaultKeys.version, active[0].version),
          ),
        );
      await db
        .delete(vaultSecrets)
        .where(
          and(
            eq(vaultSecrets.organisationId, organisationId),
            eq(vaultSecrets.keyVersion, active[0].version),
          ),
        );
    }
  }

  return createKek(organisationId);
}

export async function createKek(organisationId: string) {
  const db = getDatabase();
  const last = await db
    .select({ version: vaultKeys.version })
    .from(vaultKeys)
    .where(eq(vaultKeys.organisationId, organisationId))
    .orderBy(desc(vaultKeys.version))
    .limit(1);

  const nextVersion = (last[0]?.version ?? 0) + 1;
  const raw = randomBytes(KEY_SIZE);
  const wrapped = encryptWithKey(raw, getRootKey());

  await db.insert(vaultKeys).values({
    organisationId,
    version: nextVersion,
    status: "active",
    wrappedKey: wrapped.ciphertext,
    wrapIv: wrapped.iv,
    wrapTag: wrapped.authTag,
    algorithm: ALGORITHM,
  });

  return { version: nextVersion, key: raw };
}

export async function rotateKek(organisationId: string) {
  const db = getDatabase();
  await db
    .update(vaultKeys)
    .set({ status: "retired", retiredAt: new Date() })
    .where(and(eq(vaultKeys.organisationId, organisationId), eq(vaultKeys.status, "active")));

  const created = await createKek(organisationId);

  // Re-wrap every secret under the new KEK. Ciphertext itself is not
  // re-encrypted: we keep the per-record DEK and only swap the DEK wrapping.
  const secrets = await db
    .select()
    .from(vaultSecrets)
    .where(eq(vaultSecrets.organisationId, organisationId));

  for (const secret of secrets) {
    const oldKek = await loadKek(organisationId, secret.keyVersion);
    const dek = decryptWithKey(
      { ciphertext: secret.wrappedDek, iv: secret.dekIv, authTag: secret.dekTag },
      oldKek,
    );
    const rewrapped = encryptWithKey(dek, created.key);
    await db
      .update(vaultSecrets)
      .set({
        keyVersion: created.version,
        wrappedDek: rewrapped.ciphertext,
        dekIv: rewrapped.iv,
        dekTag: rewrapped.authTag,
        rotatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(vaultSecrets.id, secret.id));
  }

  return { version: created.version, secretsRewrapped: secrets.length };
}

export interface PutSecretInput {
  organisationId: string;
  scope: string;
  name: string;
  value: string;
  metadata?: Record<string, unknown>;
  expiresAt?: Date | null;
}

export async function putSecret(input: PutSecretInput) {
  const db = getDatabase();
  const kek = await getOrCreateActiveKek(input.organisationId);

  const dek = randomBytes(KEY_SIZE);
  const wrappedDek = encryptWithKey(dek, kek.key);
  const payload = encryptWithKey(Buffer.from(input.value, "utf8"), dek);

  const existing = await db
    .select({ id: vaultSecrets.id })
    .from(vaultSecrets)
    .where(
      and(
        eq(vaultSecrets.organisationId, input.organisationId),
        eq(vaultSecrets.scope, input.scope),
        eq(vaultSecrets.name, input.name),
      ),
    )
    .limit(1);

  const values = {
    organisationId: input.organisationId,
    scope: input.scope,
    name: input.name,
    keyVersion: kek.version,
    wrappedDek: wrappedDek.ciphertext,
    dekIv: wrappedDek.iv,
    dekTag: wrappedDek.authTag,
    ciphertext: payload.ciphertext,
    iv: payload.iv,
    authTag: payload.authTag,
    metadata: (input.metadata ?? {}) as Record<string, unknown>,
    expiresAt: input.expiresAt ?? null,
    updatedAt: new Date(),
  };

  if (existing[0]) {
    await db
      .update(vaultSecrets)
      .set({ ...values, rotatedAt: new Date() })
      .where(eq(vaultSecrets.id, existing[0].id));
    return existing[0].id;
  }

  const [row] = await db.insert(vaultSecrets).values(values).returning();
  return row!.id;
}

export async function getSecret(
  organisationId: string,
  scope: string,
  name: string,
): Promise<string | null> {
  const db = getDatabase();
  const rows = await db
    .select()
    .from(vaultSecrets)
    .where(
      and(
        eq(vaultSecrets.organisationId, organisationId),
        eq(vaultSecrets.scope, scope),
        eq(vaultSecrets.name, name),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return null;

  const kek = await loadKek(organisationId, row.keyVersion);
  const dek = decryptWithKey(
    { ciphertext: row.wrappedDek, iv: row.dekIv, authTag: row.dekTag },
    kek,
  );
  const plaintext = decryptWithKey(
    { ciphertext: row.ciphertext, iv: row.iv, authTag: row.authTag },
    dek,
  );
  return plaintext.toString("utf8");
}

export async function deleteSecret(organisationId: string, scope: string, name: string) {
  const db = getDatabase();
  await db
    .delete(vaultSecrets)
    .where(
      and(
        eq(vaultSecrets.organisationId, organisationId),
        eq(vaultSecrets.scope, scope),
        eq(vaultSecrets.name, name),
      ),
    );
}

export async function listSecrets(organisationId: string, scope?: string) {
  const db = getDatabase();
  const whereClause = scope
    ? and(eq(vaultSecrets.organisationId, organisationId), eq(vaultSecrets.scope, scope))
    : eq(vaultSecrets.organisationId, organisationId);
  const rows = await db
    .select({
      id: vaultSecrets.id,
      scope: vaultSecrets.scope,
      name: vaultSecrets.name,
      keyVersion: vaultSecrets.keyVersion,
      metadata: vaultSecrets.metadata,
      expiresAt: vaultSecrets.expiresAt,
      rotatedAt: vaultSecrets.rotatedAt,
      updatedAt: vaultSecrets.updatedAt,
      createdAt: vaultSecrets.createdAt,
    })
    .from(vaultSecrets)
    .where(whereClause);
  return rows;
}

export async function purgeExpiredSecrets() {
  const db = getDatabase();
  const deleted = await db
    .delete(vaultSecrets)
    .where(lt(vaultSecrets.expiresAt, new Date()))
    .returning();
  return deleted.length;
}
