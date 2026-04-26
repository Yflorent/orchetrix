import { pgTable, uuid, varchar, timestamp, text, jsonb, uniqueIndex, index, integer, boolean, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { organisations } from './organisations';
import { agents } from './agents';
import { users } from './users';

export const capacites = pgTable('capacites', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  description: text('description'),
  // Long-form markdown body — used by type='skill' capacites as SKILL.md
  // content materialised at pulse time for `claude --add-dir`.
  body: text('body'),
  version: varchar('version', { length: 50 }).notNull().default('1.0.0'),
  type: varchar('type', { length: 50 }).notNull().default('custom'),
  category: varchar('category', { length: 100 }),
  configSchema: jsonb('config_schema'),
  sourceUrl: text('source_url'),
  icon: varchar('icon', { length: 10 }),
  isPublic: boolean('is_public').notNull().default(false),
  deprecated: boolean('deprecated').notNull().default(false),
  createdByAgentId: uuid('created_by_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_capacites_org_slug').on(table.organisationId, table.slug),
  index('idx_capacites_org').on(table.organisationId),
  index('idx_capacites_type').on(table.organisationId, table.type),
  index('idx_capacites_category').on(table.organisationId, table.category),
  index('idx_capacites_public').on(table.isPublic),
]);

export const capaciteVersions = pgTable('capacite_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  capaciteId: uuid('capacite_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  version: varchar('version', { length: 50 }).notNull(),
  major: integer('major').notNull(),
  minor: integer('minor').notNull(),
  patch: integer('patch').notNull(),
  prerelease: varchar('prerelease', { length: 100 }),
  changelog: text('changelog'),
  configSchema: jsonb('config_schema'),
  metadata: jsonb('metadata').default({}),
  sourceUrl: text('source_url'),
  checksum: varchar('checksum', { length: 128 }),
  status: varchar('status', { length: 30 }).notNull().default('draft'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_capacite_versions_cap_ver').on(table.capaciteId, table.version),
  index('idx_capacite_versions_cap').on(table.capaciteId),
  index('idx_capacite_versions_semver').on(table.capaciteId, table.major, table.minor, table.patch),
  index('idx_capacite_versions_status').on(table.capaciteId, table.status),
]);

export const agentCapacites = pgTable('agent_capacites', {
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  capaciteId: uuid('capacite_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  versionId: uuid('version_id').references(() => capaciteVersions.id, { onDelete: 'set null' }),
  config: jsonb('config').default({}),
  pinVersion: boolean('pin_version').notNull().default(false),
  installedAt: timestamp('installed_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('pk_agent_capacites').on(table.agentId, table.capaciteId),
]);

export const marketplaceListings = pgTable('marketplace_listings', {
  id: uuid('id').defaultRandom().primaryKey(),
  capaciteId: uuid('capacite_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 500 }).notNull(),
  shortDescription: varchar('short_description', { length: 300 }),
  longDescription: text('long_description'),
  category: varchar('category', { length: 100 }).notNull(),
  tags: jsonb('tags').default([]),
  icon: varchar('icon', { length: 10 }),
  bannerUrl: text('banner_url'),
  screenshotUrls: jsonb('screenshot_urls').default([]),
  pricingModel: varchar('pricing_model', { length: 30 }).notNull().default('free'),
  priceCents: integer('price_cents').default(0),
  currency: varchar('currency', { length: 3 }).default('EUR'),
  status: varchar('status', { length: 30 }).notNull().default('draft'),
  featuredAt: timestamp('featured_at', { withTimezone: true }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  installCount: integer('install_count').notNull().default(0),
  avgRating: integer('avg_rating'),
  ratingCount: integer('rating_count').notNull().default(0),
  metadata: jsonb('metadata').default({}),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_marketplace_capacite').on(table.capaciteId),
  index('idx_marketplace_org').on(table.organisationId),
  index('idx_marketplace_category').on(table.category),
  index('idx_marketplace_status').on(table.status),
  index('idx_marketplace_featured').on(table.featuredAt),
  index('idx_marketplace_rating').on(table.avgRating),
  index('idx_marketplace_installs').on(table.installCount),
]);

export const marketplaceRatings = pgTable('marketplace_ratings', {
  id: uuid('id').defaultRandom().primaryKey(),
  listingId: uuid('listing_id').notNull().references(() => marketplaceListings.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
  rating: integer('rating').notNull(),
  title: varchar('title', { length: 255 }),
  review: text('review'),
  helpful: integer('helpful').notNull().default(0),
  status: varchar('status', { length: 30 }).notNull().default('published'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_marketplace_ratings_listing_org').on(table.listingId, table.organisationId),
  index('idx_marketplace_ratings_listing').on(table.listingId),
  index('idx_marketplace_ratings_org').on(table.organisationId),
  index('idx_marketplace_ratings_rating').on(table.listingId, table.rating),
  check('chk_rating_range', sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
]);

export const marketplaceInstallations = pgTable('marketplace_installations', {
  id: uuid('id').defaultRandom().primaryKey(),
  listingId: uuid('listing_id').notNull().references(() => marketplaceListings.id, { onDelete: 'cascade' }),
  capaciteId: uuid('capacite_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  versionId: uuid('version_id').references(() => capaciteVersions.id, { onDelete: 'set null' }),
  installedByUserId: uuid('installed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  installedByAgentId: uuid('installed_by_agent_id').references(() => agents.id, { onDelete: 'set null' }),
  status: varchar('status', { length: 30 }).notNull().default('active'),
  autoUpdate: boolean('auto_update').notNull().default(true),
  config: jsonb('config').default({}),
  installedAt: timestamp('installed_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  uninstalledAt: timestamp('uninstalled_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('uq_marketplace_install_listing_org').on(table.listingId, table.organisationId),
  index('idx_marketplace_install_org').on(table.organisationId),
  index('idx_marketplace_install_cap').on(table.capaciteId),
  index('idx_marketplace_install_status').on(table.organisationId, table.status),
]);

export const capaciteDependencies = pgTable('capacite_dependencies', {
  id: uuid('id').defaultRandom().primaryKey(),
  capaciteId: uuid('capacite_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  dependsOnId: uuid('depends_on_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  versionConstraint: varchar('version_constraint', { length: 100 }),
  optional: boolean('optional').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_capacite_dep').on(table.capaciteId, table.dependsOnId),
  index('idx_capacite_dep_cap').on(table.capaciteId),
  index('idx_capacite_dep_depends').on(table.dependsOnId),
]);
