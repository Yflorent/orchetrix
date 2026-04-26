import { pgTable, uuid, varchar, timestamp, jsonb, integer, index } from 'drizzle-orm/pg-core';
import { organisations } from './organisations.js';

export const organisationSandboxes = pgTable('organisation_sandboxes', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  sourceOrganisationId: uuid('source_organisation_id').notNull().references(() => organisations.id, { onDelete: 'restrict' }),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  status: varchar('status', { length: 20 }).notNull().default('active'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  maxAgents: integer('max_agents').notNull().default(5),
  maxMissions: integer('max_missions').notNull().default(20),
  config: jsonb('config').notNull().default({}),
  createdByUserId: uuid('created_by_user_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (table) => [
  index('idx_sandboxes_org').on(table.organisationId),
  index('idx_sandboxes_source_org').on(table.sourceOrganisationId),
  index('idx_sandboxes_status').on(table.status),
  index('idx_sandboxes_expires_at').on(table.expiresAt),
]);
