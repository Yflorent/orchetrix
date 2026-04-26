import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  boolean,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations';
import { agents } from './agents';

export const mcpServers = pgTable('mcp_servers', {
  id: uuid('id').defaultRandom().primaryKey(),
  organisationId: uuid('organisation_id').notNull().references(() => organisations.id, { onDelete: 'cascade' }),
  agentId: uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  url: text('url').notNull(),
  transport: varchar('transport', { length: 20 }).notNull().default('stdio'),
  authType: varchar('auth_type', { length: 50 }),
  authConfig: jsonb('auth_config').default({}),
  tools: jsonb('tools').default([]),
  resources: jsonb('resources').default([]),
  enabled: boolean('enabled').notNull().default(true),
  preset: varchar('preset', { length: 50 }),
  metadata: jsonb('metadata').default({}),
  lastConnectedAt: timestamp('last_connected_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_mcp_servers_agent').on(table.agentId),
  index('idx_mcp_servers_org').on(table.organisationId),
  uniqueIndex('uq_mcp_servers_agent_name').on(table.agentId, table.name),
]);
