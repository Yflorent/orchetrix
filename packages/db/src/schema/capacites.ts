import { pgTable, uuid, varchar, timestamp, text, jsonb, uniqueIndex } from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';

export const capacites = pgTable('capacites', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  description: text('description'),
  version: varchar('version', { length: 50 }).notNull().default('1.0.0'),
  type: varchar('type', { length: 50 }).notNull().default('custom'),
  configSchema: jsonb('config_schema'),
  sourceUrl: text('source_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('uq_capacites_org_slug').on(table.organisationId, table.slug),
]);

export const agentCapacites = pgTable('agent_capacites', {
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  capaciteId: uuid('capacite_id').notNull().references(() => capacites.id, { onDelete: 'cascade' }),
  config: jsonb('config').default({}),
  installedAt: timestamp('installed_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('pk_agent_capacites').on(table.agentId, table.capaciteId),
]);
