import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  boolean,
  jsonb,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { users } from './users';

// Master key encryption keys (KEK) used for envelope encryption of secrets.
// Actual bytes are NOT stored in DB: the column holds a ciphertext wrapped by
// the process-level root key (from VAULT_ROOT_KEY env). Rotation creates a new
// row with a new version; older versions stay for decryption until secrets are
// re-wrapped.
export const vaultKeys = pgTable('vault_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('active'),
  wrappedKey: text('wrapped_key').notNull(),
  wrapIv: text('wrap_iv').notNull(),
  wrapTag: text('wrap_tag').notNull(),
  algorithm: varchar('algorithm', { length: 32 }).notNull().default('aes-256-gcm'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  retiredAt: timestamp('retired_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('uq_vault_keys_org_version').on(table.organisationId, table.version),
  index('idx_vault_keys_status').on(table.organisationId, table.status),
]);

// Encrypted secret entries. Each record stores a ciphertext produced by a
// per-record data key derived from a KEK. The DEK is inlined and wrapped by
// KEK (envelope pattern) to allow key rotation without touching every record.
export const vaultSecrets = pgTable('vault_secrets', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  scope: varchar('scope', { length: 64 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  keyVersion: integer('key_version').notNull(),
  wrappedDek: text('wrapped_dek').notNull(),
  dekIv: text('dek_iv').notNull(),
  dekTag: text('dek_tag').notNull(),
  ciphertext: text('ciphertext').notNull(),
  iv: text('iv').notNull(),
  authTag: text('auth_tag').notNull(),
  metadata: jsonb('metadata').notNull().default({}),
  rotatedAt: timestamp('rotated_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_vault_secrets_org_scope_name').on(table.organisationId, table.scope, table.name),
  index('idx_vault_secrets_scope').on(table.organisationId, table.scope),
  index('idx_vault_secrets_expires').on(table.expiresAt),
]);

export const ssoProviders = pgTable('sso_providers', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  slug: varchar('slug', { length: 64 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  enabled: boolean('enabled').notNull().default(true),
  // Non-sensitive config (issuer URL, SAML SSO URL, client_id, audience, cert fingerprint, etc).
  // Sensitive pieces (client_secret, signing private key) live in vault_secrets keyed by providerId.
  config: jsonb('config').notNull().default({}),
  defaultRole: varchar('default_role', { length: 50 }).notNull().default('member'),
  autoProvision: boolean('auto_provision').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_sso_providers_org_slug').on(table.organisationId, table.slug),
  index('idx_sso_providers_org').on(table.organisationId, table.enabled),
]);

export const ssoIdentityMappings = pgTable('sso_identity_mappings', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  providerId: uuid('provider_id').notNull().references(() => ssoProviders.id, { onDelete: 'cascade' }),
  attribute: varchar('attribute', { length: 128 }).notNull(),
  matchValue: varchar('match_value', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull(),
  priority: integer('priority').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_sso_mapping_unique').on(table.providerId, table.attribute, table.matchValue, table.role),
  index('idx_sso_mappings_provider').on(table.providerId, table.priority),
]);

// Short-lived state tokens for SAML RelayState / OIDC state+nonce.
export const ssoFlowStates = pgTable('sso_flow_states', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerId: uuid('provider_id').notNull().references(() => ssoProviders.id, { onDelete: 'cascade' }),
  state: varchar('state', { length: 128 }).notNull().unique(),
  nonce: varchar('nonce', { length: 128 }),
  redirectUri: text('redirect_uri'),
  codeVerifier: text('code_verifier'),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_sso_flow_states_expires').on(table.expiresAt),
]);

export const ssoIdentities = pgTable('sso_identities', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  providerId: uuid('provider_id').notNull().references(() => ssoProviders.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  subject: varchar('subject', { length: 255 }).notNull(),
  rawAttributes: jsonb('raw_attributes').notNull().default({}),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_sso_identity_provider_subject').on(table.providerId, table.subject),
  index('idx_sso_identities_user').on(table.userId),
]);
